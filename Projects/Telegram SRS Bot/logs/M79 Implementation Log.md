# M79 Implementation Log

Status: completed

## Summary

Improved runtime blocker handoff cards by adding refresh semantics and grouping blocker sources.

## Changes

- `RUNTIME-BLOCKERS.md` now includes a `Blocking Sources` section.
- Added `scripts/update-runtime-blockers.ps1` to rerun precheck output into an existing evidence folder and regenerate `RUNTIME-BLOCKERS.md`.
- The source summary separates repository/static contract blockers, local runtime diagnostic blockers, repository handoff blockers, static warnings, and diagnostic warnings.
- The blocker card now shows runtime capture as the next valid command only after required failures are cleared.
- Static contract audit now checks that the generated blocker card keeps the source summary.

## Verification

- PowerShell parser checks for changed scripts.
- Static contract audit.
- Generated evidence folder smoke check for `RUNTIME-BLOCKERS.md`.

## Remaining Gate

MVP remains no-go until a real runtime machine collects passing Node/npm/PostgreSQL/Telegram evidence, M42 is completed, M20 is approved, and the 7-day pilot evidence exists.
