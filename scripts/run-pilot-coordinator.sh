#!/usr/bin/env bash

set -Eeuo pipefail
umask 077

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "$script_dir/lib/common.sh"

root="$(repo_root)"
env_file="${LANGUAGE_NOTI_ENV_FILE:-$root/.env}"
runtime_dir="${XDG_RUNTIME_DIR:-/tmp}"
lock_file="$runtime_dir/language-noti-pilot-coordinator.lock"
timer_name="language-noti-pilot.timer"
pilot_start_date="2026-08-27"
pilot_end_date="2026-09-02"

npm_bin="${PILOT_NPM_BIN:-npm}"
psql_bin="${PILOT_PSQL_BIN:-psql}"
flock_bin="${PILOT_FLOCK_BIN:-flock}"
systemctl_bin="${PILOT_SYSTEMCTL_BIN:-systemctl}"
date_bin="${PILOT_DATE_BIN:-date}"
sender_check_bin="${PILOT_SENDER_CHECK_BIN:-$root/scripts/check-sender-state.sh}"

disable_timer() {
  "$systemctl_bin" --user disable --now "$timer_name" >/dev/null 2>&1 || true
}

stop_timer_on_error() {
  local exit_code=$?
  trap - ERR
  printf 'Pilot coordinator failed; disabling %s before another automatic run.\n' "$timer_name" >&2
  disable_timer
  exit "$exit_code"
}
trap stop_timer_on_error ERR

fail_closed() {
  local message="$1"
  trap - ERR
  printf '%s\n' "$message" >&2
  disable_timer
  exit 1
}

if [[ "$env_file" != /* ]]; then
  env_file="$(absolute_path "$env_file")"
fi
load_env_file "$env_file"

nvm_dir="${NVM_DIR:-$HOME/.nvm}"
if [[ -s "$nvm_dir/nvm.sh" ]]; then
  set +u
  # shellcheck disable=SC1090
  source "$nvm_dir/nvm.sh"
  set -u
fi

for command_name in node "$npm_bin" "$psql_bin" "$flock_bin" "$systemctl_bin" "$date_bin" "$sender_check_bin"; do
  if ! command -v "$command_name" >/dev/null 2>&1; then
    fail_closed "$command_name is required by the pilot coordinator."
  fi
done

for env_name in DATABASE_URL PSQL_DATABASE_URL TELEGRAM_BOT_TOKEN; do
  if [[ -z "${!env_name:-}" ]]; then
    fail_closed "$env_name is required by the pilot coordinator."
  fi
done

if [[ "${APP_ENV:-}" == "test" && -n "${PILOT_LOCAL_DATE_OVERRIDE:-}" ]]; then
  pilot_local_date="$PILOT_LOCAL_DATE_OVERRIDE"
else
  pilot_local_date="$(TZ=Asia/Seoul "$date_bin" +%F)"
fi

if [[ "$pilot_local_date" < "$pilot_start_date" ]]; then
  printf 'Pilot coordinator waiting for %s; current local date is %s.\n' "$pilot_start_date" "$pilot_local_date"
  exit 0
fi
if [[ "$pilot_local_date" > "$pilot_end_date" ]]; then
  printf 'Pilot boundary ended on %s; disabling %s.\n' "$pilot_end_date" "$timer_name"
  disable_timer
  exit 0
fi

exec {lock_fd}>"$lock_file"
if ! "$flock_bin" -n "$lock_fd"; then
  printf 'Pilot coordinator skipped: another run holds %s.\n' "$lock_file"
  exit 0
fi

scope_state="$("$psql_bin" "$PSQL_DATABASE_URL" -XAtqc "
  select
    count(*) || '|' ||
    count(*) filter (
      where u.timezone = 'Asia/Seoul'
        and (select count(*) from learning_profiles lp where lp.user_id = u.id and lp.status = 'active') = 1
    )
  from users u
  where u.status = 'active';
")"
if [[ "$scope_state" != "1|1" ]]; then
  fail_closed "Pilot coordinator scope violation: expected total-active|eligible-active = 1|1, found $scope_state."
fi

cd "$root"
"$sender_check_bin" --env "$env_file" --fail-on-risk
"$npm_bin" run preflight

coordinate_status=0
if "$npm_bin" run pilot:coordinate; then
  :
else
  coordinate_status=$?
fi

post_risk_status=0
if "$sender_check_bin" --env "$env_file" --fail-on-risk; then
  :
else
  post_risk_status=$?
fi

if ((coordinate_status != 0 || post_risk_status != 0)); then
  fail_closed "Pilot coordinator or post-send risk audit failed (coordinate=$coordinate_status, postRisk=$post_risk_status)."
fi

