#!/usr/bin/env bash

set -u -o pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "$script_dir/lib/common.sh"

evidence_path=""
profile=""
json_output=false
warn_only=false
strict=false
allow_skip_install=false
list_profiles=false
require_runtime_precheck=true
require_send=false
require_exposure_once=false
require_telegram_smoke=false
require_callback_smoke=false
require_db_evidence=false
require_pilot_decision=false
require_data_notice=false
require_decision_matrix=false
require_stop_drill=false
require_sender_recovery=false
require_daily_log=false
require_final_metrics=false
require_pilot_metrics=false

usage() {
  cat <<'EOF'
Usage: ./scripts/audit-evidence-pack.sh --evidence-path PATH [options]

  --profile NAME       runtime-base, pre-m42, pre-m20, db-evidence,
                       sender-risk, pilot-daily, post-pilot, exposure-callback
  --list-profiles      List profiles and exit
  --json               Emit machine-readable JSON
  --warn-only          Return zero even when required evidence fails
  --strict             Treat unchecked checklist items as failures
  --allow-skip-install Do not require 01-npm-install.txt
EOF
}

while (($# > 0)); do
  case "$1" in
    --evidence-path) evidence_path="${2:?--evidence-path requires a path}"; shift 2 ;;
    --profile) profile="${2:?--profile requires a name}"; shift 2 ;;
    --list-profiles) list_profiles=true; shift ;;
    --json) json_output=true; shift ;;
    --warn-only) warn_only=true; shift ;;
    --strict) strict=true; shift ;;
    --allow-skip-install) allow_skip_install=true; shift ;;
    --require-send) require_send=true; shift ;;
    --require-exposure-once) require_exposure_once=true; shift ;;
    --require-telegram-smoke) require_telegram_smoke=true; shift ;;
    --require-callback-smoke) require_callback_smoke=true; shift ;;
    --require-db-evidence) require_db_evidence=true; shift ;;
    --require-pilot-decision) require_pilot_decision=true; shift ;;
    --require-data-notice) require_data_notice=true; shift ;;
    --require-decision-matrix) require_decision_matrix=true; shift ;;
    --require-stop-drill) require_stop_drill=true; shift ;;
    --require-sender-recovery-note) require_sender_recovery=true; shift ;;
    --require-daily-pilot-log) require_daily_log=true; shift ;;
    --require-final-metrics) require_final_metrics=true; shift ;;
    --require-pilot-metrics) require_pilot_metrics=true; shift ;;
    -h|--help) usage; exit 0 ;;
    *) printf 'Unknown argument: %s\n' "$1" >&2; usage >&2; exit 2 ;;
  esac
done

if [[ "$list_profiles" == true ]]; then
  cat <<'EOF'
Available evidence audit profiles

- runtime-base: baseline runtime evidence
- pre-m42: runtime, send, callback, Telegram, DB, notice, and stop controls
- pre-m20: pre-m42 plus M42 matrix and M20 decision
- db-evidence: M21 PostgreSQL snapshots
- sender-risk: stop drill and sender recovery note
- pilot-daily: daily log and final metrics templates
- post-pilot: decision, logs, and final metric query evidence
- exposure-callback: runtime, send, exposure-once, Telegram, and callback smoke
EOF
  exit 0
fi

require_jq || exit 1
[[ -n "$evidence_path" ]] || { printf '%s\n' '--evidence-path is required.' >&2; exit 2; }
[[ -d "$evidence_path" ]] || { printf 'Evidence path not found: %s\n' "$evidence_path" >&2; exit 1; }
cd "$(repo_root)" || exit 1
evidence_absolute="$(absolute_path "$evidence_path")"

case "${profile,,}" in
  ""|runtime-base) ;;
  pre-m42)
    require_send=true; require_exposure_once=true; require_telegram_smoke=true; require_callback_smoke=true
    require_db_evidence=true; require_data_notice=true; require_stop_drill=true ;;
  pre-m20)
    require_send=true; require_exposure_once=true; require_telegram_smoke=true; require_callback_smoke=true
    require_db_evidence=true; require_pilot_decision=true; require_data_notice=true
    require_decision_matrix=true; require_stop_drill=true ;;
  db-evidence) require_db_evidence=true; require_runtime_precheck=false ;;
  sender-risk) require_stop_drill=true; require_sender_recovery=true; require_runtime_precheck=false ;;
  pilot-daily) require_daily_log=true; require_final_metrics=true; require_runtime_precheck=false ;;
  post-pilot) require_pilot_decision=true; require_daily_log=true; require_final_metrics=true; require_pilot_metrics=true; require_runtime_precheck=false ;;
  exposure-callback) require_send=true; require_exposure_once=true; require_telegram_smoke=true; require_callback_smoke=true ;;
  *) printf 'Unknown profile: %s\n' "$profile" >&2; exit 2 ;;
esac

checks='[]'
add_check() {
  local name="$1" status="$2" detail="$3" required="${4:-true}"
  checks="$(jq -c --arg name "$name" --arg status "$status" --arg detail "$detail" --argjson required "$required" \
    '. + [{name:$name,status:$status,detail:$detail,required:$required}]' <<<"$checks")"
}

check_file() {
  local name="$1" relative="$2" required="${3:-true}"
  if [[ -s "$evidence_path/$relative" ]]; then
    add_check "$name" pass "$relative exists and is not empty." "$required"
  else
    [[ "$required" == true ]] && add_check "$name" fail "Missing or empty $relative" true \
      || add_check "$name" warn "Missing or empty $relative" false
  fi
}

check_exists() {
  local name="$1" relative="$2" required="${3:-true}"
  if [[ -f "$evidence_path/$relative" ]]; then
    add_check "$name" pass "$relative exists." "$required"
  else
    [[ "$required" == true ]] && add_check "$name" fail "Missing $relative" true \
      || add_check "$name" warn "Missing $relative" false
  fi
}

check_any_file() {
  local name="$1" required="$2"
  shift 2
  local pattern match found=false
  for pattern in "$@"; do
    while IFS= read -r match; do
      [[ -s "$match" ]] && found=true
    done < <(compgen -G "$evidence_path/$pattern" || true)
  done
  if [[ "$found" == true ]]; then
    add_check "$name" pass "A matching non-empty evidence file exists." "$required"
  elif [[ "$required" == true ]]; then
    add_check "$name" fail "No matching non-empty evidence file found." true
  else
    add_check "$name" warn "No matching non-empty evidence file found." false
  fi
}

check_file "commit metadata" commit.txt
check_exists "git status metadata" git-status.txt
check_exists "git diff metadata" git-diff-stat.txt
check_file "evidence README" README.md
check_file "evidence checklist" CHECKLIST.md false
check_file "static contract audit JSON" 00-static-contract-audit.json false
check_file "runtime evidence precheck JSON" 00-runtime-evidence-precheck.json "$require_runtime_precheck"
check_file "runtime blocker card" RUNTIME-BLOCKERS.md "$require_runtime_precheck"

if [[ -s "$evidence_path/00-runtime-evidence-precheck.json" ]] && jq -e . >/dev/null 2>&1 <"$evidence_path/00-runtime-evidence-precheck.json"; then
  if [[ "$(jq -r '.ok' "$evidence_path/00-runtime-evidence-precheck.json")" == true ]]; then
    add_check "runtime evidence precheck summary" pass "Precheck reported ok=true." "$require_runtime_precheck"
  elif [[ "$require_runtime_precheck" == true ]]; then
    add_check "runtime evidence precheck summary" fail "Precheck did not pass." true
  else
    add_check "runtime evidence precheck summary" warn "Precheck did not pass." false
  fi
fi
if [[ -s "$evidence_path/RUNTIME-BLOCKERS.md" ]] && rg -q 'Status: PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED' "$evidence_path/RUNTIME-BLOCKERS.md"; then
  add_check "runtime blocker status" pass "Blocker card has the precheck-passed status." "$require_runtime_precheck"
elif [[ "$require_runtime_precheck" == true ]]; then
  add_check "runtime blocker status" fail "Blocker card is missing the precheck-passed status." true
fi

runtime_files=(
  "npm install|01-npm-install.txt"
  "prisma validate|02-prisma-validate.txt"
  "prisma generate|03-prisma-generate.txt"
  "prisma migrate deploy|04-prisma-migrate-deploy.txt"
  "preflight|05-preflight.txt"
  "build|06-build.txt"
  "test|07-test.txt"
)
for item in "${runtime_files[@]}"; do
  name="${item%%|*}"; relative="${item#*|}"
  if [[ "$relative" == 01-npm-install.txt && "$allow_skip_install" == true ]]; then
    check_file "$name" "$relative" false
  else
    check_file "$name" "$relative"
  fi
done

manifest="$evidence_path/runtime-capture-manifest.json"
if [[ ! -s "$manifest" ]] || ! jq -e . >/dev/null 2>&1 <"$manifest"; then
  add_check "runtime manifest" fail "runtime-capture-manifest.json is missing or invalid."
else
  add_check "runtime manifest" pass "Manifest is valid JSON."
  commit_text="$(tr -d '[:space:]' <"$evidence_path/commit.txt" 2>/dev/null || true)"
  manifest_commit="$(jq -r '.commit // ""' "$manifest")"
  [[ "$manifest_commit" == "$commit_text" && "$manifest_commit" =~ ^[0-9a-f]{40}$ ]] \
    && add_check "runtime manifest commit" pass "Manifest commit matches commit.txt." \
    || add_check "runtime manifest commit" fail "Manifest commit does not match commit.txt."
  manifest_path="$(jq -r '.evidencePath // ""' "$manifest")"
  [[ "$manifest_path" == "$evidence_absolute" ]] \
    && add_check "runtime manifest evidence path" pass "Manifest evidence path matches the audited folder." \
    || add_check "runtime manifest evidence path" fail "Manifest evidence path does not match $evidence_absolute."
  [[ "$(jq -r '.dryRun // false' "$manifest")" == false ]] \
    && add_check "runtime manifest dry run" pass "Manifest is not a dry run." \
    || add_check "runtime manifest dry run" fail "Dry-run manifests are not runtime evidence."
  [[ "$(jq -r '.worktreeDirty // false' "$manifest")" == false ]] \
    && add_check "runtime manifest worktree" pass "Capture started from a clean worktree." \
    || add_check "runtime manifest worktree" fail "Capture started from a dirty worktree."
  [[ "$(jq -r '.stoppedByFailure // false' "$manifest")" == false ]] \
    && add_check "runtime manifest completion" pass "Capture was not stopped by failure." \
    || add_check "runtime manifest completion" fail "Capture stopped by failure."

  required_steps=("${runtime_files[@]}")
  [[ "$allow_skip_install" == true ]] && required_steps=("${required_steps[@]:1}")
  if [[ "$require_send" == true ]]; then
    required_steps+=("plan once|11-plan-once.txt" "sender state before send|12-sender-state-before-send.txt" "send once|13-send-once.txt")
  fi
  [[ "$require_exposure_once" == true ]] && required_steps+=("exposure once|38-exposure-once.txt")
  missing_steps=()
  for item in "${required_steps[@]}"; do
    step_name="${item%%|*}"; step_output="${item#*|}"
    if ! jq -e --arg step "$step_name" --arg output "$step_output" \
      '.steps[]? | select(.step == $step and .output == $output and .skipped != true and .exitCode == 0)' "$manifest" >/dev/null; then
      missing_steps+=("$step_name -> $step_output")
    fi
  done
  if ((${#missing_steps[@]} == 0)); then
    add_check "runtime manifest required steps" pass "Manifest contains all required successful steps."
  else
    add_check "runtime manifest required steps" fail "Missing or failed steps: ${missing_steps[*]}"
  fi
  if [[ "$require_send" == true && "$(jq -r '.includeSend // false' "$manifest")" != true ]]; then
    add_check "send manifest flag" fail "Manifest does not include send steps."
  fi
  if [[ "$require_exposure_once" == true && "$(jq -r '.includeExposureOnce // false' "$manifest")" != true ]]; then
    add_check "exposure once manifest flag" fail "Manifest does not include exposure:once."
  fi
fi

if [[ -s "$evidence_path/05-preflight.txt" ]] && rg -q '"ok"[[:space:]]*:[[:space:]]*true' "$evidence_path/05-preflight.txt"; then
  add_check "preflight ok" pass "05-preflight.txt reports ok=true."
else
  add_check "preflight ok" fail "05-preflight.txt does not report ok=true."
fi

if [[ "$require_send" == true ]]; then
  check_file "plan once" 11-plan-once.txt
  check_file "sender state before send" 12-sender-state-before-send.txt
  check_file "send once" 13-send-once.txt
  if [[ -s "$evidence_path/13-send-once.txt" ]] && rg -q '"unrecordedCount"[[:space:]]*:[[:space:]]*[1-9]|"status"[[:space:]]*:[[:space:]]*"(sent_unrecorded|failed_unrecorded)"' "$evidence_path/13-send-once.txt"; then
    add_check "unrecorded send outcome" fail "Send output contains an unrecorded outcome."
  fi
fi
if [[ "$require_exposure_once" == true ]]; then
  check_file "exposure once" 38-exposure-once.txt
  if [[ -s "$evidence_path/38-exposure-once.txt" ]] && rg -q '"unrecordedCount"[[:space:]]*:[[:space:]]*[1-9]|"status"[[:space:]]*:[[:space:]]*"(sent_unrecorded|failed_unrecorded)"' "$evidence_path/38-exposure-once.txt"; then
    add_check "unrecorded exposure once outcome" fail "Exposure output contains an unrecorded outcome."
  fi
fi

if [[ "$require_telegram_smoke" == true ]]; then
  check_any_file "telegram command smoke evidence" true '09-telegram-command-smoke.*' '09-*telegram*.*'
  check_any_file "telegram settings/remove/pause evidence" true '10-telegram-settings-remove-pause.*' '10-*telegram*.*'
fi
if [[ "$require_callback_smoke" == true ]]; then
  check_any_file "callback exposure smoke evidence" true '39-exposure-callback-smoke.*' '39-*exposure*callback*.*'
  check_any_file "callback review smoke evidence" true '40-review-callback-smoke.*' '40-*review*callback*.*'
fi

if [[ "$require_db_evidence" == true ]]; then
  for item in \
    'db connect|14-db-connect.txt' 'db users|15-users.txt' 'db user settings|16-user-settings.txt' \
    'db vocabulary|17-vocabulary.txt' 'db daily state|18-daily-state.txt' 'db exposure batches|19-exposure-batches.txt' \
    'db exposure batch items|20-exposure-batch-items.txt' 'db duplicate batches|21-duplicate-batches.txt' \
    'db exposure events|22-exposure-events.txt' 'db sent batches|23-sent-batches.txt' \
    'db duplicate message ids|24-duplicate-telegram-message-ids.txt' 'db window violations|25-window-violations.txt' \
    'db max pings violations|26-max-pings-violations.txt' 'db opened events|27-opened-events.txt' \
    'db review sessions|28-review-sessions.txt' 'db review items|29-review-items.txt' \
    'db review answers|30-review-answers.txt' 'db duplicate review answers|31-duplicate-review-answers.txt' \
    'db weak review answers|32-weak-review-answers.txt' 'db next plan items|33-next-plan-items.txt'; do
    check_file "${item%%|*}" "${item#*|}"
  done
fi

[[ "$require_pilot_decision" == true ]] && check_any_file "pilot decision record" true 'M20-DECISION.md' '*decision*.md'
[[ "$require_data_notice" == true ]] && check_any_file "data notice evidence" true 'DATA-NOTICE.md' '*data-notice*.*' '*notice*.png'
[[ "$require_decision_matrix" == true ]] && check_any_file "operator decision matrix" true 'M42-OPERATOR-MATRIX.md' '*operator-matrix*.*'
[[ "$require_stop_drill" == true ]] && check_any_file "operator stop drill" true 'STOP-DRILL.md' '*stop-drill*.*'
[[ "$require_sender_recovery" == true ]] && check_any_file "sender recovery note" true 'SENDER-RECOVERY-NOTE.md' '*recovery-note*.*'
[[ "$require_daily_log" == true ]] && check_any_file "daily pilot log" true 'M46-DAILY-PILOT-LOG.md' '*daily-pilot-log*.*'
[[ "$require_final_metrics" == true ]] && check_any_file "final pilot metrics" true 'M46-FINAL-METRICS.md' '*final-metrics*.*'
if [[ "$require_pilot_metrics" == true ]]; then
  check_file "pilot metric active days" 34-active-days.txt
  check_file "pilot metric delivery reliability" 35-delivery-reliability.txt
  check_file "pilot metric review completion" 36-review-completion.txt
  check_file "pilot metric backlog trend" 37-backlog-trend.txt
fi

if [[ -s "$evidence_path/CHECKLIST.md" ]]; then
  item_count="$(rg -c '^- \[[ xX]\]' "$evidence_path/CHECKLIST.md" || true)"
  unchecked_count="$(rg -c '^- \[ \]' "$evidence_path/CHECKLIST.md" || true)"
  if ((item_count > 0 && unchecked_count == 0)); then
    add_check "evidence checklist completion" pass "All $item_count checklist items are checked." false
  elif [[ "$strict" == true ]]; then
    add_check "evidence checklist completion" fail "$unchecked_count of $item_count checklist items are unchecked." true
  else
    add_check "evidence checklist completion" warn "$unchecked_count of $item_count checklist items are unchecked." false
  fi
fi

failures="$(jq '[.[] | select(.required == true and .status == "fail")] | length' <<<"$checks")"
warnings="$(jq '[.[] | select(.status == "warn")] | length' <<<"$checks")"
ok=false
((failures == 0)) && ok=true
next_actions="$(jq '[.[] | select(.required == true and .status == "fail") | {check:.name,action:"Fill or recapture the required artifact, then rerun this Bash audit.",reference:"NEXT-RUNTIME-STEPS.md"}]' <<<"$checks")"
result="$(jq -n --argjson ok "$ok" --arg auditedAt "$(date --iso-8601=seconds)" --arg evidencePath "$evidence_absolute" \
  --arg profile "${profile:-runtime-base}" --argjson requiredFailures "$failures" --argjson warnings "$warnings" \
  --argjson nextActions "$next_actions" --argjson checks "$checks" \
  '{ok:$ok,auditedAt:$auditedAt,evidencePath:$evidencePath,profile:$profile,requiredFailures:$requiredFailures,warnings:$warnings,nextActions:$nextActions,checks:$checks}')"

if [[ "$json_output" == true ]]; then
  jq . <<<"$result"
else
  printf 'Evidence audit: %s\n\n' "$evidence_absolute"
  while IFS=$'\t' read -r status name detail; do
    case "$status" in pass) marker=OK ;; warn) marker=WARN ;; *) marker=FAIL ;; esac
    printf '[%s] %s: %s\n' "$marker" "$name" "$detail"
  done < <(jq -r '.checks[] | [.status,.name,.detail] | @tsv' <<<"$result")
  printf '\nRequired failures: %s; warnings: %s\n' "$failures" "$warnings"
  [[ "$ok" == true ]] && printf 'No required evidence failures found. Manual review may still be required.\n' \
    || printf 'Required evidence failures found. Do not treat this pack as gate-passing.\n'
fi

[[ "$ok" == true || "$warn_only" == true ]]
