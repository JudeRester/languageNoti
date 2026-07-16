#!/usr/bin/env bash

set -u -o pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "$script_dir/lib/common.sh"

root="evidence"
name=""
env_path=".env"
skip_diagnostics=false

usage() {
  printf 'Usage: ./scripts/new-evidence-run.sh [--root DIR] [--name NAME] [--env PATH] [--skip-diagnostics]\n'
}

while (($# > 0)); do
  case "$1" in
    --root) root="${2:?--root requires a directory}"; shift 2 ;;
    --name) name="${2:?--name requires a value}"; shift 2 ;;
    --env) env_path="${2:?--env requires a path}"; shift 2 ;;
    --skip-diagnostics) skip_diagnostics=true; shift ;;
    -h|--help) usage; exit 0 ;;
    *) printf 'Unknown argument: %s\n' "$1" >&2; usage >&2; exit 2 ;;
  esac
done

cd "$(repo_root)" || exit 1
safe_name="$(sed -E 's/[^A-Za-z0-9_.-]+/-/g; s/^-+|-+$//g' <<<"$name")"
stamp="$(date -u +%Y%m%d-%H%M%S)"
folder_name="mvp-$stamp"
[[ -n "$safe_name" ]] && folder_name+="-$safe_name"
evidence="$root/$folder_name"
mkdir -p -- "$evidence"

git rev-parse HEAD >"$evidence/commit.txt" 2>&1 || true
git status --short >"$evidence/git-status.txt" 2>&1 || true
git diff --stat >"$evidence/git-diff-stat.txt" 2>&1 || true

cat >"$evidence/README.md" <<EOF
# Runtime Evidence Run

- Created: $(date --iso-8601=seconds)
- Platform standard: Linux + Bash 5+
- Commit: $(cat "$evidence/commit.txt")
- Evidence path: $evidence

Docker is optional. Runtime evidence must use the PostgreSQL 16 database identified by \`DATABASE_URL\` and host \`psql\`.

Follow \`NEXT-STEPS.md\`. Do not commit this folder.
EOF

cat >"$evidence/NEXT-STEPS.md" <<EOF
# Evidence Run Next Steps

1. Fix all failures in \`RUNTIME-BLOCKERS.md\`.
2. Refresh blockers:

   \`./scripts/update-runtime-blockers.sh --evidence-path "$evidence" --env "$env_path"\`

3. Capture non-send runtime gates:

   \`./scripts/capture-runtime-evidence.sh --evidence-path "$evidence" --env "$env_path" --redact\`

4. After command smoke and sender review, capture send and callback paths:

   \`./scripts/capture-runtime-evidence.sh --evidence-path "$evidence" --env "$env_path" --include-send --include-exposure-once --fail-on-sender-risk --redact\`

5. Audit with \`./scripts/audit-evidence-pack.sh --evidence-path "$evidence" --profile pre-m42\`.

The runtime manifest must match this folder and \`commit.txt\`.
EOF

cat >"$evidence/CHECKLIST.md" <<'EOF'
# MVP Evidence Checklist

- [ ] Runtime precheck passed.
- [ ] Prisma validation, generation, and migration passed.
- [ ] Application preflight reported `"ok": true`.
- [ ] Build and tests passed.
- [ ] Telegram command smoke was captured.
- [ ] Sender-state report was reviewed before send.
- [ ] Exposure and review callback smoke was captured.
- [ ] Database snapshots were captured.
- [ ] Data notice was sent before pilot activity.
- [ ] M42 and M20 decisions were completed.
EOF

cat >"$evidence/DATA-NOTICE.md" <<'EOF'
# Pilot Data Notice

Status: NOT SENT

- Pilot user:
- Sent at:
- Channel/evidence:
- Notice text:
EOF

cat >"$evidence/STOP-DRILL.md" <<'EOF'
# Operator Stop Drill

Status: NOT REVIEWED

- Operator:
- Reviewed/executed at:
- Time to stop sends:
- User pause confirmed:
- Database state checked:
- Result: pass / fail
EOF

cat >"$evidence/SENDER-RECOVERY-NOTE.md" <<'EOF'
# Sender Recovery Note

Status: NOT REQUIRED / NOT FILLED

- Observed risk:
- Telegram evidence:
- Database evidence:
- Decision:
- Retry authorized by:
EOF

cat >"$evidence/M42-OPERATOR-MATRIX.md" <<'EOF'
# M42 Operator Matrix

Status: NOT REVIEWED

- Runtime: pass / caution / no-go
- Telegram commands: pass / caution / no-go
- Planning: pass / caution / no-go
- Sending: pass / caution / no-go
- Callbacks: pass / caution / no-go
- Consent: pass / caution / no-go
- Operator control: pass / caution / no-go
- Final recommendation: go / no-go
- Reason:
EOF

cat >"$evidence/M20-DECISION.md" <<'EOF'
# M20 Go/No-Go Decision

Status: NOT DECIDED

- Gate owner:
- Date:
- Commit:
- Evidence folder:
- Decision: go / no-go
- Reason:
EOF

cat >"$evidence/M46-DAILY-PILOT-LOG.md" <<'EOF'
# M46 Daily Pilot Log

Status: NOT STARTED

| Day | Date | Planned | Sent | Reviewed | Carryover | Backlog | Notes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
EOF

cat >"$evidence/M46-FINAL-METRICS.md" <<'EOF'
# M46 Final Pilot Metrics

Status: NOT CALCULATED

- Active days:
- Daily exposure delivery rate:
- Review start rate:
- Review completion rate:
- Carryover stable: yes / no
- Final decision: continue / revise / stop
EOF

if [[ "$skip_diagnostics" == false ]]; then
  set +e
  ./scripts/static-contract-audit.sh >"$evidence/00-static-contract-audit.txt" 2>&1
  static_text_exit=$?
  ./scripts/static-contract-audit.sh --json >"$evidence/00-static-contract-audit.json" 2>&1
  static_json_exit=$?
  printf 'text=%s\njson=%s\n' "$static_text_exit" "$static_json_exit" >"$evidence/00-static-contract-audit-exit-codes.txt"

  ./scripts/preflight-diagnostics.sh --env "$env_path" >"$evidence/00-preflight-diagnostics.txt" 2>&1
  diag_text_exit=$?
  ./scripts/preflight-diagnostics.sh --env "$env_path" --json >"$evidence/00-preflight-diagnostics.json" 2>&1
  diag_json_exit=$?
  printf 'text=%s\njson=%s\n' "$diag_text_exit" "$diag_json_exit" >"$evidence/00-preflight-diagnostics-exit-codes.txt"

  ./scripts/update-runtime-blockers.sh --evidence-path "$evidence" --env "$env_path" >/dev/null 2>&1
  set -e
else
  cat >"$evidence/RUNTIME-BLOCKERS.md" <<'EOF'
# Runtime Blockers

Status: NOT PASSED

Diagnostics were skipped. Run `scripts/update-runtime-blockers.sh` before capture.
EOF
fi

printf 'Created evidence run: %s\n' "$evidence"
printf 'Next: open %s/NEXT-STEPS.md\n' "$evidence"
