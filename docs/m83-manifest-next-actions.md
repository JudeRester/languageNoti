# M83 Manifest Next Actions

Status: draft

## Goal

Make M82 manifest failures actionable without weakening evidence gates.

## Change

`scripts/audit-evidence-pack.sh` now gives targeted next actions for M82 manifest failures:

- `runtime manifest required steps`: rerun capture with the required options until each required output has a matching non-skipped `exitCode 0` manifest step
- `send manifest flag`: rerun `scripts/capture-runtime-evidence.sh` with `--include-send --fail-on-sender-risk`
- `exposure once manifest flag`: rerun `scripts/capture-runtime-evidence.sh` with `--include-exposure-once`

Generic runtime manifest failures still route to the M36 capture runbook.

## Why

M82 made manifest flags and required step records gate-relevant. Operators now need the audit output to say which capture option was missing, not just that a runtime manifest failed.

## Verification

Use the static contract audit:

```bash
./scripts/static-contract-audit.sh
```

Use M37 JSON output on an evidence fixture with a missing manifest flag and inspect `nextActions`.
