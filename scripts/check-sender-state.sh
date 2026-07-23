#!/usr/bin/env bash

set -u -o pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "$script_dir/lib/common.sh"

env_path=".env"
database_url="${DATABASE_URL:-}"
output_path=""
stale_minutes=15
recent_hours=48
fail_on_risk=false

usage() {
  cat <<'EOF'
Usage: ./scripts/check-sender-state.sh [options]

Options:
  --env PATH              Env file (default: .env)
  --database-url URL      Override DATABASE_URL
  --output PATH           Write the report to PATH
  --stale-minutes N       Sending lock age threshold (default: 15)
  --recent-hours N        Failed batch lookback (default: 48)
  --fail-on-risk          Exit 2 when sender risks are found

The Linux path always uses host psql and DATABASE_URL. Docker is not required.
EOF
}

while (($# > 0)); do
  case "$1" in
    --env) env_path="${2:?--env requires a path}"; shift 2 ;;
    --database-url) database_url="${2:?--database-url requires a URL}"; shift 2 ;;
    --output) output_path="${2:?--output requires a path}"; shift 2 ;;
    --stale-minutes) stale_minutes="${2:?--stale-minutes requires a number}"; shift 2 ;;
    --recent-hours) recent_hours="${2:?--recent-hours requires a number}"; shift 2 ;;
    --fail-on-risk) fail_on_risk=true; shift ;;
    -h|--help) usage; exit 0 ;;
    *) printf 'Unknown argument: %s\n' "$1" >&2; usage >&2; exit 2 ;;
  esac
done

[[ "$stale_minutes" =~ ^[0-9]+$ ]] || { printf 'stale minutes must be a non-negative integer.\n' >&2; exit 2; }
[[ "$recent_hours" =~ ^[0-9]+$ ]] || { printf 'recent hours must be a non-negative integer.\n' >&2; exit 2; }
command -v psql >/dev/null 2>&1 || { printf 'psql is required on PATH.\n' >&2; exit 1; }

if [[ -z "$database_url" && -f "$env_path" ]]; then
  load_env_file "$env_path" || exit 1
  database_url="${DATABASE_URL:-}"
fi
[[ -n "$database_url" ]] || { printf 'DATABASE_URL is missing. Set it in the environment, .env, or --database-url.\n' >&2; exit 1; }
database_url="$(psql_database_url "$database_url")"

report_sql="$(mktemp)"
risk_sql="$(mktemp)"
report_output="$(mktemp)"
trap 'rm -f "$report_sql" "$risk_sql" "$report_output"' EXIT

cat >"$report_sql" <<SQL
\\pset pager off
\\echo === sender_state_report ===
select now() as checked_at, current_database() as database_name, current_user as database_user,
       inet_server_addr() as server_addr, inet_server_port() as server_port;

\\echo === stale_sending_batches ===
select id, user_id, learning_date, scheduled_for, status, attempt_count, locked_at, lock_owner, last_error
from exposure_batches
where status = 'sending' and locked_at < now() - interval '$stale_minutes minutes'
order by locked_at asc, scheduled_for asc limit 50;

\\echo === failed_recent_batches ===
select id, user_id, learning_date, scheduled_for, status, attempt_count, last_error, updated_at
from exposure_batches
where status = 'failed' and updated_at >= now() - interval '$recent_hours hours'
order by updated_at desc, scheduled_for desc limit 50;

\\echo === due_scheduled_batches ===
select b.id, b.user_id, u.status as user_status, b.learning_date, b.scheduled_for,
       b.scheduled_local_time, b.item_count, b.attempt_count
from exposure_batches b join users u on u.id = b.user_id
where b.status = 'scheduled' and b.scheduled_for <= now()
order by b.scheduled_for asc, b.id asc limit 50;

\\echo === prior_local_date_open_batches ===
select b.id, b.user_id, u.status as user_status, u.timezone, b.learning_date,
       (now() at time zone u.timezone)::date as current_local_date,
       b.scheduled_for, b.status, b.attempt_count, b.locked_at, b.lock_owner, b.last_error
from exposure_batches b join users u on u.id = b.user_id
where b.status in ('scheduled', 'sending')
  and b.learning_date < ((now() at time zone u.timezone)::date)
order by b.learning_date asc, b.scheduled_for asc, b.id asc limit 50;

\\echo === duplicate_telegram_message_ids ===
select telegram_message_id, count(*) as batch_count, string_agg(id, ', ' order by id) as batch_ids
from exposure_batches where telegram_message_id is not null
group by telegram_message_id having count(*) > 1
order by batch_count desc, telegram_message_id asc;

\\echo === duplicate_idempotency_keys ===
select idempotency_key, count(*) as batch_count, string_agg(id, ', ' order by id) as batch_ids
from exposure_batches group by idempotency_key having count(*) > 1
order by batch_count desc, idempotency_key asc;

\\echo === batch_item_count_mismatches ===
select b.id, b.user_id, b.learning_date, b.status, b.item_count as batch_item_count, count(i.id) as actual_item_rows
from exposure_batches b left join exposure_batch_items i on i.batch_id = b.id
group by b.id, b.user_id, b.learning_date, b.status, b.item_count
having b.item_count <> count(i.id)
order by b.learning_date desc, b.id asc limit 50;

\\echo === batch_sequence_gaps ===
select batch_id, count(*) as item_rows, min(sequence) as min_sequence,
       max(sequence) as max_sequence, count(distinct sequence) as distinct_sequences
from exposure_batch_items group by batch_id
having min(sequence) <> 1 or max(sequence) <> count(*) or count(distinct sequence) <> count(*)
order by batch_id asc limit 50;

\\echo === max_pings_violations ===
select b.user_id, b.learning_date, count(*) as snapshotted_sent_batches,
       max(b.planned_max_pings_per_day) as planned_max_pings_per_day
from exposure_batches b
where b.status = 'sent' and b.planned_max_pings_per_day is not null
group by b.user_id, b.learning_date
having count(*) > max(b.planned_max_pings_per_day)
order by b.learning_date desc, b.user_id asc;

\\echo === allowed_window_violation_candidates ===
select b.id, b.user_id, b.learning_date, b.scheduled_local_time,
       s.allowed_window_start, s.allowed_window_end, b.status, b.sent_at
from exposure_batches b join user_settings s on s.user_id = b.user_id
where b.status in ('scheduled', 'sending')
  and (b.scheduled_local_time < s.allowed_window_start or b.scheduled_local_time > s.allowed_window_end)
order by b.learning_date desc, b.scheduled_local_time asc limit 50;

\\echo === sent_policy_snapshot_violations ===
select id, user_id, learning_date, scheduled_local_time,
       planned_allowed_window_start, planned_allowed_window_end, status, sent_at
from exposure_batches
where status = 'sent'
  and planned_allowed_window_start is not null
  and planned_allowed_window_end is not null
  and (
    scheduled_local_time < planned_allowed_window_start
    or scheduled_local_time > planned_allowed_window_end
  )
order by learning_date desc, scheduled_local_time asc limit 50;

\\echo === sent_batches_missing_policy_snapshot ===
select id, user_id, learning_date, scheduled_local_time, status, sent_at
from exposure_batches
where status = 'sent'
  and (
    planned_allowed_window_start is null
    or planned_allowed_window_end is null
    or planned_max_pings_per_day is null
  )
order by learning_date desc, scheduled_local_time asc limit 50;

\\echo === paused_or_blocked_due_batches ===
select b.id, b.user_id, u.status as user_status, b.learning_date, b.scheduled_for, b.status, b.attempt_count
from exposure_batches b join users u on u.id = b.user_id
where b.status in ('scheduled', 'sending') and b.scheduled_for <= now() and u.status <> 'active'
order by b.scheduled_for asc, b.id asc limit 50;

\\echo === repeated_attempt_or_operator_review_batches ===
select id, user_id, learning_date, scheduled_for, status, attempt_count, last_error, updated_at
from exposure_batches
where attempt_count > 1 or last_error like 'blocked:%' or last_error like 'rate_limited:%'
order by updated_at desc, scheduled_for desc limit 50;
SQL

cat >"$risk_sql" <<SQL
select
  (select count(*) from exposure_batches where status = 'sending' and locked_at < now() - interval '$stale_minutes minutes')
  + (select count(*) from exposure_batches b join users u on u.id = b.user_id where b.status in ('scheduled', 'sending') and b.learning_date < ((now() at time zone u.timezone)::date))
  + (select count(*) from (select telegram_message_id from exposure_batches where telegram_message_id is not null group by telegram_message_id having count(*) > 1) x)
  + (select count(*) from (select idempotency_key from exposure_batches group by idempotency_key having count(*) > 1) x)
  + (select count(*) from (select b.id from exposure_batches b left join exposure_batch_items i on i.batch_id = b.id group by b.id, b.item_count having b.item_count <> count(i.id)) x)
  + (select count(*) from (select batch_id from exposure_batch_items group by batch_id having min(sequence) <> 1 or max(sequence) <> count(*) or count(distinct sequence) <> count(*)) x)
  + (select count(*) from (select b.user_id, b.learning_date from exposure_batches b where b.status = 'sent' and b.planned_max_pings_per_day is not null group by b.user_id, b.learning_date having count(*) > max(b.planned_max_pings_per_day)) x)
  + (select count(*) from exposure_batches b join user_settings s on s.user_id = b.user_id where b.status in ('scheduled', 'sending') and (b.scheduled_local_time < s.allowed_window_start or b.scheduled_local_time > s.allowed_window_end))
  + (select count(*) from exposure_batches where status = 'sent' and planned_allowed_window_start is not null and planned_allowed_window_end is not null and (scheduled_local_time < planned_allowed_window_start or scheduled_local_time > planned_allowed_window_end))
  + (select count(*) from exposure_batches b join users u on u.id = b.user_id where b.status in ('scheduled', 'sending') and b.scheduled_for <= now() and u.status <> 'active')
  + (select count(*) from exposure_batches where attempt_count > 1 or last_error like 'blocked:%' or last_error like 'rate_limited:%')
as risk_count;
SQL

if ! psql "$database_url" -X -v ON_ERROR_STOP=1 -f "$report_sql" >"$report_output" 2>&1; then
  cat "$report_output" >&2
  exit 1
fi

if [[ -n "$output_path" ]]; then
  mkdir -p -- "$(dirname -- "$output_path")"
  cp -- "$report_output" "$output_path"
  printf 'Wrote sender state report: %s\n' "$output_path"
else
  cat "$report_output"
fi

if [[ "$fail_on_risk" == true ]]; then
  risk_count="$(psql "$database_url" -XAtq -v ON_ERROR_STOP=1 -f "$risk_sql")" || exit 1
  risk_count="${risk_count//[[:space:]]/}"
  if [[ "$risk_count" =~ ^[0-9]+$ ]] && ((risk_count > 0)); then
    printf 'Sender state risks found: %s. Inspect the report before sending.\n' "$risk_count" >&2
    exit 2
  fi
fi
