#!/usr/bin/env bash

set -u -o pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "$script_dir/lib/common.sh"

env_path=".env"
json_output=false
while (($# > 0)); do
  case "$1" in
    --env) env_path="${2:?--env requires a path}"; shift 2 ;;
    --json) json_output=true; shift ;;
    -h|--help) printf 'Usage: ./scripts/runtime-evidence-precheck.sh [--env PATH] [--json]\n'; exit 0 ;;
    *) printf 'Unknown argument: %s\n' "$1" >&2; exit 2 ;;
  esac
done

require_jq || exit 1
cd "$(repo_root)" || exit 1

checks='[]'
add_check() {
  local name="$1" ok="$2" status="$3" detail="$4" required="${5:-true}" action="${6:-}"
  checks="$(jq -c --arg name "$name" --argjson ok "$ok" --arg status "$status" \
    --arg detail "$detail" --argjson required "$required" --arg action "$action" \
    '. + [{name:$name,ok:$ok,status:$status,detail:$detail,required:$required,action:$action}]' <<<"$checks")"
}

head_commit="$(git rev-parse HEAD 2>/dev/null || true)"
git_status="$(git status --porcelain 2>/dev/null || true)"
if [[ "$head_commit" =~ ^[0-9a-f]{40}$ ]]; then
  add_check "git available" true git "HEAD $head_commit"
else
  add_check "git available" false git "Could not read git HEAD." true "Install Git and run inside the repository."
fi
if [[ -z "$git_status" ]]; then
  add_check "clean worktree" true git-status "git status --porcelain is clean."
else
  add_check "clean worktree" false git-status "Uncommitted changes are present." true "Commit intended changes before collecting passing runtime evidence."
fi

[[ -f .gitignore ]] && rg -q '^evidence/$' .gitignore \
  && add_check "evidence gitignore" true presence "evidence/ is ignored." \
  || add_check "evidence gitignore" false missing "evidence/ must be ignored." true "Add evidence/ to .gitignore."

for path in package.json .env.example prisma/schema.prisma NEXT-RUNTIME-STEPS.md \
  scripts/new-evidence-run.sh scripts/update-runtime-blockers.sh scripts/capture-runtime-evidence.sh \
  scripts/audit-evidence-pack.sh scripts/check-sender-state.sh; do
  if [[ -s "$path" ]]; then
    add_check "handoff:$path" true presence "$path exists."
  else
    add_check "handoff:$path" false missing "$path is missing or empty." true "Restore $path."
  fi
done

run_json_check() {
  local name="$1" command_path="$2"
  shift 2
  local output exit_code parsed required_count warning_count
  output="$($command_path "$@" --json 2>&1)"
  exit_code=$?
  if ! jq -e . >/dev/null 2>&1 <<<"$output"; then
    add_check "$name" false invalid-json "$command_path did not return valid JSON (exit $exit_code)." true "Run $command_path without --json and fix the reported error."
    return
  fi
  parsed="$output"
  required_count="$(jq '[.checks[] | select(.required == true and .ok != true)] | length' <<<"$parsed")"
  warning_count="$(jq '[.checks[] | select(.required != true and .ok != true)] | length' <<<"$parsed")"
  if [[ "$(jq -r '.ok' <<<"$parsed")" == true && "$exit_code" -eq 0 ]]; then
    add_check "$name" true audit "$command_path passed; warnings=$warning_count."
  else
    add_check "$name" false audit "$command_path exit=$exit_code; requiredFailures=$required_count; warnings=$warning_count." true "Fix the required failures listed below."
  fi
  while IFS=$'\t' read -r child_name child_ok child_status child_detail child_required child_action; do
    [[ "$child_ok" == true ]] && continue
    add_check "$name:$child_name" "$child_ok" "$child_status" "$child_detail" "$child_required" "$child_action"
  done < <(jq -r '.checks[] | [.name,.ok,.status,.detail,.required,.action] | @tsv' <<<"$parsed")
}

run_json_check "static contract audit" ./scripts/static-contract-audit.sh
run_json_check "preflight diagnostics" ./scripts/preflight-diagnostics.sh --env "$env_path"

required_failures="$(jq '[.[] | select(.required == true and .ok != true)] | length' <<<"$checks")"
warnings="$(jq '[.[] | select(.required != true and .ok != true)] | length' <<<"$checks")"
static_failures="$(jq '[.[] | select((.name == "static contract audit" or (.name | startswith("static contract audit:"))) and .required == true and .ok != true)] | length' <<<"$checks")"
diagnostic_failures="$(jq '[.[] | select((.name == "preflight diagnostics" or (.name | startswith("preflight diagnostics:"))) and .required == true and .ok != true)] | length' <<<"$checks")"
ok=false
((required_failures == 0)) && ok=true
result="$(jq -n \
  --argjson ok "$ok" --arg checkedAt "$(date --iso-8601=seconds)" --arg commit "$head_commit" --arg envPath "$env_path" \
  --argjson requiredFailures "$required_failures" --argjson warnings "$warnings" \
  --argjson staticContractRequiredFailures "$static_failures" --argjson diagnosticsRequiredFailures "$diagnostic_failures" \
  --argjson checks "$checks" \
  '{ok:$ok,checkedAt:$checkedAt,commit:$commit,envPath:$envPath,requiredFailures:$requiredFailures,warnings:$warnings,staticContractRequiredFailures:$staticContractRequiredFailures,diagnosticsRequiredFailures:$diagnosticsRequiredFailures,checks:$checks,nextCommands:["./scripts/new-evidence-run.sh --name runtime","./scripts/update-runtime-blockers.sh --evidence-path \"$evidence\"","./scripts/capture-runtime-evidence.sh --evidence-path \"$evidence\" --redact"]}')"

if [[ "$json_output" == true ]]; then
  jq . <<<"$result"
else
  printf 'Linux MVP runtime evidence precheck\n\n'
  while IFS=$'\t' read -r ok_value required name status detail action; do
    if [[ "$ok_value" == true ]]; then marker=OK; elif [[ "$required" == true ]]; then marker=FAIL; else marker=WARN; fi
    printf '[%s] %s: %s - %s\n' "$marker" "$name" "$status" "$detail"
    [[ "$ok_value" == true || -z "$action" ]] || printf '      Next: %s\n' "$action"
  done < <(jq -r '.checks[] | [.ok,.required,.name,.status,.detail,.action] | @tsv' <<<"$result")
  printf '\nDocker is not a precheck requirement. A reachable PostgreSQL 16 database is.\n'
  [[ "$ok" == true ]] && printf 'Precheck passed; runtime evidence is still required.\n' || printf 'Precheck did not pass. Fix required failures before capture.\n'
fi

[[ "$ok" == true ]]
