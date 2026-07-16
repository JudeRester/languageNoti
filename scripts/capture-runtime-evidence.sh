#!/usr/bin/env bash

set -u -o pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "$script_dir/lib/common.sh"

evidence_path=""
root="evidence"
name="runtime"
env_path=".env"
include_send=false
include_exposure_once=false
fail_on_sender_risk=false
continue_on_failure=false
skip_install=false
skip_evidence_diagnostics=false
allow_dirty_worktree=false
redact=false
dry_run=false

usage() {
  cat <<'EOF'
Usage: ./scripts/capture-runtime-evidence.sh [options]

  --evidence-path PATH       Existing evidence folder; creates one when omitted
  --root DIR                 Evidence root when creating a folder
  --name NAME                Evidence run suffix (default: runtime)
  --env PATH                 Env file (default: .env)
  --include-send             Capture plan, sender-state, and send once
  --include-exposure-once    Capture exposure:once
  --fail-on-sender-risk      Stop when sender-state risks are present
  --continue-on-failure      Continue later steps after a failed command
  --skip-install             Skip npm install/npm ci (not gate-passing by default)
  --skip-evidence-diagnostics Skip blocker refresh before capture
  --allow-dirty-worktree     Diagnostic-only capture from a dirty worktree
  --redact                   Redact DATABASE_URL and Telegram token in text output
  --dry-run                  Record skipped manifest steps without executing commands
EOF
}

while (($# > 0)); do
  case "$1" in
    --evidence-path) evidence_path="${2:?--evidence-path requires a path}"; shift 2 ;;
    --root) root="${2:?--root requires a directory}"; shift 2 ;;
    --name) name="${2:?--name requires a value}"; shift 2 ;;
    --env) env_path="${2:?--env requires a path}"; shift 2 ;;
    --include-send) include_send=true; shift ;;
    --include-exposure-once) include_exposure_once=true; shift ;;
    --fail-on-sender-risk) fail_on_sender_risk=true; shift ;;
    --continue-on-failure) continue_on_failure=true; shift ;;
    --skip-install) skip_install=true; shift ;;
    --skip-evidence-diagnostics) skip_evidence_diagnostics=true; shift ;;
    --allow-dirty-worktree) allow_dirty_worktree=true; shift ;;
    --redact) redact=true; shift ;;
    --dry-run) dry_run=true; shift ;;
    -h|--help) usage; exit 0 ;;
    *) printf 'Unknown argument: %s\n' "$1" >&2; usage >&2; exit 2 ;;
  esac
done

require_jq || exit 1
cd "$(repo_root)" || exit 1

if [[ -z "$evidence_path" ]]; then
  creation_output="$(./scripts/new-evidence-run.sh --root "$root" --name "$name" --env "$env_path" --skip-diagnostics)" || exit 1
  evidence_path="$(sed -n 's/^Created evidence run: //p' <<<"$creation_output" | tail -n 1)"
fi
[[ -d "$evidence_path" ]] || { printf 'Evidence path not found: %s\n' "$evidence_path" >&2; exit 1; }

if [[ "$dry_run" == false ]]; then
  load_env_file "$env_path" || exit 1
  : "${DATABASE_URL:?DATABASE_URL missing after loading $env_path}"
  : "${TELEGRAM_BOT_TOKEN:?TELEGRAM_BOT_TOKEN missing after loading $env_path}"
fi

commit="$(git rev-parse HEAD 2>/dev/null || true)"
git_status="$(git status --porcelain 2>/dev/null || true)"
worktree_dirty=false
[[ -n "$git_status" ]] && worktree_dirty=true
evidence_absolute="$(absolute_path "$evidence_path")"
manifest_path="$evidence_path/runtime-capture-manifest.json"
steps='[]'
stopped_by_failure=false
failure_message=""
overall_exit=0

write_manifest() {
  jq -n \
    --arg capturedAt "$(date --iso-8601=seconds)" \
    --arg commit "$commit" \
    --arg evidencePath "$evidence_absolute" \
    --arg envPath "$env_path" \
    --argjson includeSend "$include_send" \
    --argjson includeExposureOnce "$include_exposure_once" \
    --argjson failOnSenderRisk "$fail_on_sender_risk" \
    --argjson skipInstall "$skip_install" \
    --argjson dryRun "$dry_run" \
    --argjson worktreeDirty "$worktree_dirty" \
    --argjson stoppedByFailure "$stopped_by_failure" \
    --arg failureMessage "$failure_message" \
    --argjson steps "$steps" \
    '{capturedAt:$capturedAt,commit:$commit,evidencePath:$evidencePath,envPath:$envPath,platform:"linux-bash",includeSend:$includeSend,includeExposureOnce:$includeExposureOnce,failOnSenderRisk:$failOnSenderRisk,skipInstall:$skipInstall,dryRun:$dryRun,worktreeDirty:$worktreeDirty,stoppedByFailure:$stoppedByFailure,failureMessage:$failureMessage,steps:$steps}' \
    >"$manifest_path"
}

append_step() {
  local step="$1" output="$2" exit_code="$3" skipped="$4" started_at="$5" finished_at="$6"
  local exit_json=null
  [[ "$exit_code" =~ ^-?[0-9]+$ ]] && exit_json="$exit_code"
  steps="$(jq -c --arg step "$step" --arg output "$output" --argjson exitCode "$exit_json" \
    --argjson skipped "$skipped" --arg startedAt "$started_at" --arg finishedAt "$finished_at" \
    '. + [{step:$step,output:$output,exitCode:$exitCode,skipped:$skipped,startedAt:$startedAt,finishedAt:$finishedAt}]' <<<"$steps")"
  write_manifest
}

run_step() {
  local step="$1" output_name="$2"
  shift 2
  local output_path="$evidence_path/$output_name" started_at finished_at exit_code
  started_at="$(date --iso-8601=seconds)"
  if [[ "$dry_run" == true ]]; then
    printf 'DRY RUN: %q ' "$@" >"$output_path"
    printf '\n' >>"$output_path"
    finished_at="$(date --iso-8601=seconds)"
    append_step "$step" "$output_name" null true "$started_at" "$finished_at"
    return 0
  fi

  "$@" >"$output_path" 2>&1
  exit_code=$?
  [[ "$redact" == true ]] && redact_file "$output_path"
  finished_at="$(date --iso-8601=seconds)"
  append_step "$step" "$output_name" "$exit_code" false "$started_at" "$finished_at"
  if ((exit_code != 0)); then
    overall_exit="$exit_code"
    failure_message="$step failed with exit code $exit_code."
    stopped_by_failure=true
    write_manifest
    printf '%s\n' "$failure_message" >&2
    return "$exit_code"
  fi
  return 0
}

should_run() {
  [[ "$stopped_by_failure" == false || "$continue_on_failure" == true ]]
}

write_manifest

if [[ "$worktree_dirty" == true && "$allow_dirty_worktree" == false ]]; then
  stopped_by_failure=true
  failure_message="Worktree is dirty. Commit intended changes before evidence capture."
  overall_exit=1
  write_manifest
  printf '%s\n' "$failure_message" >&2
  exit "$overall_exit"
fi

if [[ "$skip_evidence_diagnostics" == false && "$dry_run" == false ]]; then
  ./scripts/update-runtime-blockers.sh --evidence-path "$evidence_path" --env "$env_path" >"$evidence_path/00-blocker-refresh.txt" 2>&1
  blocker_exit=$?
  [[ "$redact" == true ]] && redact_file "$evidence_path/00-blocker-refresh.txt"
  if ((blocker_exit != 0)); then
    stopped_by_failure=true
    failure_message="Runtime evidence precheck failed; inspect RUNTIME-BLOCKERS.md."
    overall_exit="$blocker_exit"
    write_manifest
    printf '%s\n' "$failure_message" >&2
  fi
fi

if should_run; then
  if [[ "$skip_install" == true ]]; then
    append_step "npm install" "01-npm-install.txt" null true "$(date --iso-8601=seconds)" "$(date --iso-8601=seconds)"
    printf 'Skipped by --skip-install.\n' >"$evidence_path/01-npm-install.txt"
  elif [[ -f package-lock.json ]]; then
    run_step "npm install" "01-npm-install.txt" npm ci || true
  else
    run_step "npm install" "01-npm-install.txt" npm install || true
  fi
fi
should_run && run_step "prisma validate" "02-prisma-validate.txt" npm run prisma:validate || true
should_run && run_step "prisma generate" "03-prisma-generate.txt" npm run prisma:generate || true
should_run && run_step "prisma migrate deploy" "04-prisma-migrate-deploy.txt" npm run prisma:migrate:deploy || true
should_run && run_step "preflight" "05-preflight.txt" npm run preflight || true
should_run && run_step "build" "06-build.txt" npm run build || true
should_run && run_step "test" "07-test.txt" npm test || true

if [[ "$include_send" == true ]]; then
  should_run && run_step "plan once" "11-plan-once.txt" npm run plan:once || true
  if should_run; then
    sender_args=(./scripts/check-sender-state.sh --env "$env_path")
    [[ "$fail_on_sender_risk" == true ]] && sender_args+=(--fail-on-risk)
    run_step "sender state before send" "12-sender-state-before-send.txt" "${sender_args[@]}" || true
  fi
  should_run && run_step "send once" "13-send-once.txt" npm run send:once || true
fi

if [[ "$include_exposure_once" == true ]]; then
  should_run && run_step "exposure once" "38-exposure-once.txt" npm run exposure:once || true
fi

write_manifest
printf 'Runtime capture manifest: %s\n' "$manifest_path"
if [[ "$stopped_by_failure" == true ]]; then
  exit "${overall_exit:-1}"
fi
