# M60 Runtime Evidence Precheck

Status: current — Linux/Bash

## Purpose

Summarize repository and local Linux blockers before runtime capture. This is triage only.

## Commands

```bash
./scripts/runtime-evidence-precheck.sh
./scripts/runtime-evidence-precheck.sh --json
```

For another env file:

```bash
./scripts/runtime-evidence-precheck.sh --env .env.runtime
./scripts/update-runtime-blockers.sh \
  --evidence-path "$evidence" \
  --env .env.runtime
```

## Checks

- readable Git HEAD and clean worktree
- ignored `evidence/` folder
- required repository and Bash handoff files
- Linux static contract audit
- Bash/Node/npm/`psql`/`jq` diagnostics
- required env values

Docker is reported as optional and is not a required check. A PostgreSQL database must be reachable before migrations and application preflight can pass.

## Evidence Files

- `00-runtime-evidence-precheck.txt`
- `00-runtime-evidence-precheck.json`
- `00-runtime-evidence-precheck-exit-codes.txt`
- `RUNTIME-BLOCKERS.md`

Refresh after each fix:

```bash
./scripts/update-runtime-blockers.sh --evidence-path "$evidence"
```

Wait for `PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED` before capture.
