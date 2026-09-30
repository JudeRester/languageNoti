# M81 Implementation Log

Status: completed

## Summary

Promoted runtime precheck and blocker-card status from optional evidence context to required audit gates.

## Changes

- Default evidence audit and the `runtime-base`, `pre-m42`, `pre-m20`, and `exposure-callback` profiles now fail when `00-runtime-evidence-precheck.json` is missing, invalid, or has required failures.
- Those same audit paths now require `RUNTIME-BLOCKERS.md`.
- Those same audit paths now fail unless `RUNTIME-BLOCKERS.md` says `PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED`.
- Audit next actions now point blocker failures to `scripts/update-runtime-blockers.ps1`.
- Static contract audit now checks the new evidence-audit gate.

## Verification

- PowerShell parser checks for changed scripts.
- Static contract audit.
- Evidence audit smoke showing a failed blocker card is a required failure.

## Remaining Gate

MVP remains no-go until a real runtime machine collects passing Node/npm/PostgreSQL/Telegram evidence, M42 is completed, M20 is approved, and the 7-day pilot evidence exists.
