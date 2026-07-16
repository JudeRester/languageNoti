#!/usr/bin/env bash

set -u -o pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "$script_dir/lib/common.sh"

evidence_path=""
env_path=".env"
while (($# > 0)); do
  case "$1" in
    --evidence-path) evidence_path="${2:?--evidence-path requires a path}"; shift 2 ;;
    --env) env_path="${2:?--env requires a path}"; shift 2 ;;
    -h|--help) printf 'Usage: ./scripts/update-runtime-blockers.sh --evidence-path PATH [--env PATH]\n'; exit 0 ;;
    *) printf 'Unknown argument: %s\n' "$1" >&2; exit 2 ;;
  esac
done

require_jq || exit 1
[[ -n "$evidence_path" ]] || { printf '%s\n' '--evidence-path is required.' >&2; exit 2; }
[[ -d "$evidence_path" ]] || { printf 'Evidence path not found: %s\n' "$evidence_path" >&2; exit 1; }
cd "$(repo_root)" || exit 1

text_file="$evidence_path/00-runtime-evidence-precheck.txt"
json_file="$evidence_path/00-runtime-evidence-precheck.json"
exit_file="$evidence_path/00-runtime-evidence-precheck-exit-codes.txt"
card_file="$evidence_path/RUNTIME-BLOCKERS.md"

set +e
./scripts/runtime-evidence-precheck.sh --env "$env_path" >"$text_file" 2>&1
text_exit=$?
./scripts/runtime-evidence-precheck.sh --env "$env_path" --json >"$json_file" 2>&1
json_exit=$?
set -e
printf 'text=%s\njson=%s\n' "$text_exit" "$json_exit" >"$exit_file"

if ! jq -e . >/dev/null 2>&1 <"$json_file"; then
  cat >"$card_file" <<EOF
# Runtime Blockers

Status: NOT PASSED

\`00-runtime-evidence-precheck.json\` is missing or invalid.

Do not treat this evidence folder as runtime-ready.
EOF
  printf 'Runtime blocker card could not parse precheck JSON: %s\n' "$json_file" >&2
  exit 1
fi

precheck_ok="$(jq -r '.ok' "$json_file")"
required_failures="$(jq '[.checks[] | select(.required == true and .ok != true)] | length' "$json_file")"
warnings="$(jq '[.checks[] | select(.required != true and .ok != true)] | length' "$json_file")"
if [[ "$precheck_ok" == true && "$required_failures" -eq 0 ]]; then
  status="PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED"
else
  status="NOT PASSED"
fi

{
  printf '# Runtime Blockers\n\n'
  printf 'Status: %s\n\n' "$status"
  printf 'This card is generated from `00-runtime-evidence-precheck.json`. It is blocker triage only.\n\n'
  printf '## Summary\n\n'
  printf -- '- Checked at: %s\n' "$(jq -r '.checkedAt' "$json_file")"
  printf -- '- Commit: %s\n' "$(jq -r '.commit' "$json_file")"
  printf -- '- Env path: %s\n' "$(jq -r '.envPath' "$json_file")"
  printf -- '- Precheck ok: %s\n' "$precheck_ok"
  printf -- '- Required failures: %s\n' "$required_failures"
  printf -- '- Warnings: %s\n\n' "$warnings"
  if ((required_failures > 0)); then
    printf '## Required Failures\n\n'
    jq -r '.checks[] | select(.required == true and .ok != true) | "- \(.name): \(.status) - \(.detail)\n  Next: \(.action)"' "$json_file"
    printf '\n'
  fi
  if ((warnings > 0)); then
    printf '## Warnings\n\n'
    jq -r '.checks[] | select(.required != true and .ok != true) | "- \(.name): \(.status) - \(.detail)\n  Next: \(.action)"' "$json_file"
    printf '\n'
  fi
  printf '## Refresh Command\n\n```bash\n'
  printf './scripts/update-runtime-blockers.sh --evidence-path %q --env %q\n' "$evidence_path" "$env_path"
  printf '```\n\n'
  if [[ "$status" == "PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED" ]]; then
    printf 'Next: `./scripts/capture-runtime-evidence.sh --evidence-path %s --redact`\n' "$evidence_path"
  else
    printf 'Fix required failures, then run the refresh command again. Do not capture or send yet.\n'
  fi
} >"$card_file"

printf 'Updated runtime blocker card: %s\n' "$card_file"
[[ "$precheck_ok" == true && "$text_exit" -eq 0 && "$json_exit" -eq 0 ]]
