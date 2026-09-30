#!/usr/bin/env bash

set -u -o pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "$script_dir/lib/common.sh"

json_output=false
while (($# > 0)); do
  case "$1" in
    --json) json_output=true; shift ;;
    -h|--help) printf 'Usage: ./scripts/static-contract-audit.sh [--json]\n'; exit 0 ;;
    *) printf 'Unknown argument: %s\n' "$1" >&2; exit 2 ;;
  esac
done

require_jq || exit 1
cd "$(repo_root)" || exit 1

checks='[]'
add_check() {
  local name="$1" ok="$2" status="$3" detail="$4" required="${5:-true}" action="${6:-}"
  checks="$(jq -c \
    --arg name "$name" --argjson ok "$ok" --arg status "$status" \
    --arg detail "$detail" --argjson required "$required" --arg action "$action" \
    '. + [{name:$name,ok:$ok,status:$status,detail:$detail,required:$required,action:$action}]' <<<"$checks")"
}

check_file() {
  local name="$1" path="$2" required="${3:-true}"
  if [[ -s "$path" ]]; then
    add_check "$name" true presence "$path exists and is not empty." "$required"
  else
    add_check "$name" false missing "$path is missing or empty." "$required" "Restore $path."
  fi
}

check_pattern() {
  local name="$1" path="$2" pattern="$3" detail="$4"
  if [[ -f "$path" ]] && rg -q -- "$pattern" "$path"; then
    add_check "$name" true contract "$detail"
  else
    add_check "$name" false mismatch "$detail" true "Restore the documented contract in $path."
  fi
}

required_files=(
  package.json
  prisma/schema.prisma
  prisma/migrations/20260612000000_init/migration.sql
  prisma/migrations/20260717142000_sender_policy_snapshot/migration.sql
  src/domain/defaults.ts
  src/scheduler/planner.ts
  src/scheduler/daily-planner-runner.ts
  src/exposure/sender.ts
  src/exposure/prisma-sender-repository.ts
  deploy/systemd/language-noti-bot.service.in
  docs/bot-polling-service.md
  deploy/systemd/language-noti-pilot.service.in
  deploy/systemd/language-noti-pilot.timer.in
  docs/pilot-coordinator.md
  scripts/run-pilot-coordinator.sh
  scripts/install-pilot-coordinator.sh
  src/jobs/pilot-coordinate-once.ts
  tests/pilot/coordinator-script.test.ts
  deploy/systemd/language-noti-scheduler.service.in
  deploy/systemd/language-noti-scheduler.timer.in
  docs/production-scheduler.md
  scripts/run-production-scheduler.sh
  scripts/install-production-scheduler.sh
  tests/scheduler/production-scheduler-script.test.ts
  scripts/run-bot-service.sh
  scripts/install-bot-service.sh
  src/review/prisma-review-repository.ts
  README.md
  NEXT-RUNTIME-STEPS.md
  docs/README.md
  docs/linux-runtime-standard.md
  docs/timezone-planning-policy.md
  docs/postgresql-account-setup.md
  "Projects/Telegram SRS Bot/README.md"
  "Projects/Telegram SRS Bot/MVP Milestones.md"
  "Projects/Telegram SRS Bot/Technical Architecture.md"
  "Projects/Telegram SRS Bot/Decision Log.md"
  "Projects/Telegram SRS Bot/Verification Gates.md"
  scripts/load-env.sh
  scripts/preflight-diagnostics.sh
  scripts/runtime-evidence-precheck.sh
  scripts/new-evidence-run.sh
  scripts/update-runtime-blockers.sh
  scripts/capture-runtime-evidence.sh
  scripts/check-sender-state.sh
  scripts/audit-evidence-pack.sh
  scripts/static-contract-audit.sh
)
for path in "${required_files[@]}"; do
  check_file "file:$path" "$path"
done

check_pattern "node runtime" package.json '"node"[[:space:]]*:[[:space:]]*">=22\.0\.0"' "Node.js 22+ is pinned as the minimum runtime."
check_pattern "npm runtime" package.json '"npm"[[:space:]]*:[[:space:]]*">=10\.0\.0"' "npm 10+ is pinned as the minimum runtime."
check_pattern "default timezone" src/domain/defaults.ts 'defaultUserTimezone = "Asia/Seoul"' "Default timezone remains Asia/Seoul."
check_pattern "default target" src/domain/defaults.ts 'defaultDailyTargetCount = 10' "Default daily target remains 10."
check_pattern "default window" src/domain/defaults.ts 'defaultAllowedWindow(Start|End)' "Allowed-window defaults remain explicit."
check_pattern "default max pings" src/domain/defaults.ts 'defaultMaxPingsPerDay = 2' "Default max pings remains 2."
check_pattern "planner planning instant" src/scheduler/planner.ts 'planningInstant: Date' "The planner receives an explicit planning instant."
check_pattern "planner future-slot filter" src/scheduler/planner.ts 'scheduledFor\.getTime\(\) > input\.planningInstant\.getTime\(\)' "Elapsed slots at or before the planning instant are excluded."
check_pattern "planner stable slot sequence" src/scheduler/planner.ts 'const sequence = slot\.sequence' "Remaining slots retain their canonical sequence and idempotency identity."
check_pattern "runner single planning instant" src/scheduler/daily-planner-runner.ts 'const planningInstant = this\.dependencies\.now\(\)' "Each planner run captures one authoritative instant."
check_pattern "runner time-exhausted daily state" src/scheduler/daily-planner-runner.ts 'await this\.ensurePlanningDailyState\(planningState\)' "Time-exhausted planning still records carryover without overwriting existing state."
check_pattern "runner persisted-plan recovery" src/scheduler/daily-planner-runner.ts '_sum: \{ itemCount: true \}' "Existing full or partial plans can reconstruct missing daily capacity state."
check_pattern "batch idempotency" prisma/schema.prisma 'idempotencyKey[[:space:]]+String[[:space:]]+@unique' "Exposure batch idempotency remains unique."
check_pattern "review answer uniqueness" prisma/schema.prisma '@@unique\(\[reviewSessionId, sequence\]\)' "Review answer sequence remains unique."
check_pattern "sender unrecorded success" src/exposure/sender.ts 'status: "sent_unrecorded"' "Unrecorded successful sends remain explicit stop outcomes."
check_pattern "sender unrecorded failure" src/exposure/sender.ts 'status: "failed_unrecorded"' "Unrecorded failed sends remain explicit stop outcomes."
check_pattern "sender settings join" src/exposure/prisma-sender-repository.ts 'INNER JOIN user_settings' "Due-batch claims re-read current user settings."
check_pattern "sender local date guard" src/exposure/prisma-sender-repository.ts 'exposure_batches\.learning_date.*AT TIME ZONE users\.timezone' "Due-batch claims reject stale local learning dates."
check_pattern "sender prior local date diagnostic" scripts/check-sender-state.sh 'prior_local_date_open_batches' "Sender diagnostics expose open batches from a prior user-local date."
check_pattern "sender prior local date risk count" scripts/check-sender-state.sh "b\\.status in \\('scheduled', 'sending'\\).*b\\.learning_date <" "Prior-user-local-date open batches contribute to --fail-on-risk."
check_pattern "sender window start guard" src/exposure/prisma-sender-repository.ts 'allowed_window_start::time' "Due-batch claims enforce the current local window start."
check_pattern "sender window end guard" src/exposure/prisma-sender-repository.ts 'allowed_window_end::time' "Due-batch claims enforce the current local window end."
check_pattern "sender max pings guard" src/exposure/prisma-sender-repository.ts 'sent_batches\.status.*sent' "Due-batch claims recheck current max pings."
check_pattern "batch policy snapshot" prisma/schema.prisma 'plannedMaxPingsPerDay' "Exposure batches retain their planning policy snapshot."
check_pattern "batch policy snapshot migration" prisma/migrations/20260717142000_sender_policy_snapshot/migration.sql 'planned_max_pings_per_day' "The database migration adds the sender policy snapshot columns."
check_pattern "planner persists policy snapshot" src/scheduler/prisma-planner-repository.ts 'plannedAllowedWindowStart' "Planner persistence records the policy snapshot."
check_pattern "review atomic transition" src/review/prisma-review-repository.ts 'ReviewTransitionFailed' "Review answer and sequence transition remain transaction-guarded."
check_pattern "architecture linux runtime" "Projects/Telegram SRS Bot/Technical Architecture.md" 'Operator environment: Linux with Bash 5\+' "Technical architecture defines Linux/Bash as the operator environment."
check_pattern "architecture optional docker" "Projects/Telegram SRS Bot/Technical Architecture.md" 'Docker Compose is optional' "Technical architecture keeps Docker Compose optional."
check_pattern "runtime decision" "Projects/Telegram SRS Bot/Decision Log.md" '2026-07-16 Linux runtime decision' "Decision log records the Linux runtime standard."
check_pattern "verification docker optional" "Projects/Telegram SRS Bot/Verification Gates.md" 'Docker is optional' "Verification gates do not require Docker."
check_pattern "documentation authority index" docs/README.md 'Authority Order' "The documentation index defines source-of-truth precedence."
check_pattern "milestone numbering model" "Projects/Telegram SRS Bot/MVP Milestones.md" 'M14-M86: historical work-item IDs' "Product milestones are separated from historical work-item IDs."
check_pattern "current release milestone" docs/mvp-readiness-snapshot.md 'M6 product acceptance remains incomplete' "The readiness snapshot records the closed revise decision while M6 product acceptance remains incomplete."
check_pattern "user-local planning policy" docs/timezone-planning-policy.md 'There is no product-wide or country-wide.*start of day' "Planning is defined per user IANA timezone rather than a server or country day."
check_pattern "review size contract" "Projects/Telegram SRS Bot/MVP Spec.md" '기본/최대 세션은 v0.1에서 3개' "The product spec keeps the exposure-sourced Review size at three items."
check_pattern "psql url derivation" scripts/lib/common.sh 'PSQL_DATABASE_URL' "Bash env loading derives a psql-compatible connection URL."
check_pattern "database role template" .env.example 'language_noti_app:replace-me' "The env template uses a dedicated application role placeholder."
check_pattern "database account guide" docs/postgresql-account-setup.md 'language_noti_app' "The PostgreSQL account guide defines the dedicated application role."

if rg -q 'Linux|Ubuntu' README.md NEXT-RUNTIME-STEPS.md docs/linux-runtime-standard.md \
  && rg -q 'Docker.*optional|Docker.*선택|optional.*Docker|선택.*Docker' README.md NEXT-RUNTIME-STEPS.md docs/linux-runtime-standard.md; then
  add_check "linux runtime documentation" true contract "Active runtime documents identify Linux/Bash and optional Docker."
else
  add_check "linux runtime documentation" false mismatch "Active runtime documents must identify Linux/Bash and optional Docker." true "Update README, NEXT-RUNTIME-STEPS, and docs/linux-runtime-standard.md."
fi

if rg -n -i '\.ps1|Copy-Item|Set-ExecutionPolicy|NoProfile|ExecutionPolicy|\\scripts\\|\x60\x60\x60powershell' README.md NEXT-RUNTIME-STEPS.md docs/linux-runtime-standard.md >/dev/null 2>&1; then
  detail="Active runtime documents still contain PowerShell commands."
  add_check "active docs bash-only" false mismatch "$detail" true "Replace active Windows commands with Bash commands."
else
  add_check "active docs bash-only" true contract "Active runtime documents use Bash commands only."
fi

shell_ok=true
while IFS= read -r -d '' path; do
  if ! bash -n "$path"; then
    shell_ok=false
  fi
done < <(find scripts -type f -name '*.sh' -print0)
if [[ "$shell_ok" == true ]]; then
  add_check "bash syntax" true syntax "All Bash scripts pass bash -n."
check_pattern "polling service entrypoint" deploy/systemd/language-noti-bot.service.in 'ExecStart=/usr/bin/bash @REPO_ROOT@/scripts/run-bot-service\.sh' "The user service starts the polling-only runner."
check_pattern "polling service restart" deploy/systemd/language-noti-bot.service.in 'Restart=on-failure' "Unexpected polling exits are restarted."
check_pattern "polling service no planner" scripts/install-bot-service.sh 'plan:once\|send:once\|exposure:once' "The installer rejects recurring or one-shot exposure commands in the rendered unit."
check_pattern "polling runner main only" scripts/run-bot-service.sh 'exec npm run bot:poll' "The service runner executes only the Telegram polling entrypoint."
check_pattern "polling boundary documented" docs/bot-polling-service.md 'separate.*Production Exposure Scheduler' "Polling and recurring exposure scheduling remain separate services."
check_pattern "pilot coordinator entrypoint" deploy/systemd/language-noti-pilot.service.in 'ExecStart=/usr/bin/bash @REPO_ROOT@/scripts/run-pilot-coordinator\.sh' "The pilot service starts the guarded coordinator runner."
check_pattern "pilot timer frequency" deploy/systemd/language-noti-pilot.timer.in 'OnUnitActiveSec=5min' "The accepted pilot trigger runs every five minutes."
check_pattern "pilot timer no catch-up" deploy/systemd/language-noti-pilot.timer.in 'Persistent=false' "Missed timer ticks are not replayed."
check_pattern "pilot coordinator overlap" scripts/run-pilot-coordinator.sh 'flock_bin.*-n' "The coordinator rejects overlapping runs."
check_pattern "pilot coordinator scope" scripts/run-pilot-coordinator.sh 'scope_state.*1\|1' "The coordinator enforces exactly one eligible active user."
check_pattern "pilot coordinator risk gate" scripts/run-pilot-coordinator.sh 'sender_check_bin.*--fail-on-risk' "Every coordinator run audits sender risk."
check_pattern "pilot coordinator fail closed" scripts/run-pilot-coordinator.sh 'disable --now.*timer_name' "A coordinator error persistently disables future timer runs."
check_pattern "pilot coordinator one batch" src/jobs/pilot-coordinate-once.ts 'maxBatchesPerRun = 1' "Each coordinator run attempts at most one due batch."
check_pattern "narrow M33 acceptance" docs/scheduler-readiness-decision.md 'historical acceptance completed for the 2026-08-27 one-user' "M33 acceptance remains limited to the completed fixed one-user pilot."
check_pattern "pilot coordinator date boundary" scripts/run-pilot-coordinator.sh 'pilot_end_date="2026-09-02"' "The coordinator has an explicit final local date."
check_pattern "pilot coordinator behavior tests" tests/pilot/coordinator-script.test.ts 'post-risk audit and disables the timer' "Coordinator boundary and fail-closed behavior have dedicated tests."
check_pattern "production scheduler entrypoint" deploy/systemd/language-noti-scheduler.service.in 'ExecStart=/usr/bin/bash @REPO_ROOT@/scripts/run-production-scheduler[.]sh' "The production service starts the recurring planner and sender coordinator."
check_pattern "production scheduler frequency" deploy/systemd/language-noti-scheduler.timer.in 'OnUnitInactiveSec=1min' "The production scheduler runs one minute after each completed invocation."
check_pattern "production scheduler no catch-up" deploy/systemd/language-noti-scheduler.timer.in 'Persistent=false' "Missed production scheduler ticks are not replayed."
check_pattern "production scheduler overlap" scripts/run-production-scheduler.sh 'flock_bin.*-n' "The production scheduler rejects overlapping runs."
check_pattern "production scheduler planner" scripts/run-production-scheduler.sh 'run plan:once' "Each production scheduler invocation plans user-local exposure batches."
check_pattern "production scheduler sender" scripts/run-production-scheduler.sh 'run send:once' "Each production scheduler invocation drains due exposure batches."
check_pattern "production sender after planner failure" tests/scheduler/production-scheduler-script.test.ts 'still runs the sender when planning fails' "Existing due batches remain sendable when planning fails."
else
  add_check "bash syntax" false syntax-error "At least one Bash script failed bash -n." true "Fix Bash syntax errors."
fi

required_failures="$(jq '[.[] | select(.required == true and .ok != true)] | length' <<<"$checks")"
warnings="$(jq '[.[] | select(.required != true and .ok != true)] | length' <<<"$checks")"
ok=false
((required_failures == 0)) && ok=true
result="$(jq -n --argjson ok "$ok" --arg checkedAt "$(date --iso-8601=seconds)" \
  --argjson requiredFailures "$required_failures" --argjson warnings "$warnings" --argjson checks "$checks" \
  '{ok:$ok,checkedAt:$checkedAt,requiredFailures:$requiredFailures,warnings:$warnings,checks:$checks}')"

if [[ "$json_output" == true ]]; then
  jq . <<<"$result"
else
  printf 'Linux static contract audit\n\n'
  while IFS=$'\t' read -r ok_value required name status detail action; do
    if [[ "$ok_value" == true ]]; then marker=OK; elif [[ "$required" == true ]]; then marker=FAIL; else marker=WARN; fi
    printf '[%s] %s: %s - %s\n' "$marker" "$name" "$status" "$detail"
    [[ "$ok_value" == true || -z "$action" ]] || printf '      Next: %s\n' "$action"
  done < <(jq -r '.checks[] | [.ok,.required,.name,.status,.detail,.action] | @tsv' <<<"$result")
  printf '\nRequired failures: %s; warnings: %s\n' "$required_failures" "$warnings"
fi

[[ "$ok" == true ]]
