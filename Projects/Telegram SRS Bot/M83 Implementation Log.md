# M83 Implementation Log

Status: implemented

## Goal

Keep manifest-related evidence audit failures actionable for the runtime operator.

## Changes

- `scripts/audit-evidence-pack.ps1` now maps `send manifest flag` failures to a specific `-IncludeSend -FailOnSenderRisk` capture command.
- `scripts/audit-evidence-pack.ps1` now maps `exposure once manifest flag` failures to a specific `-IncludeExposureOnce` capture command.
- `scripts/audit-evidence-pack.ps1` now maps `runtime manifest required steps` failures to rerun capture with matching non-skipped zero-exit manifest step records.
- `scripts/static-contract-audit.ps1` now guards those next-action mappings.
- Added `docs/m83-manifest-next-actions.md`.
- Updated M70, M66, M82, README, and MVP milestone notes.

## Verification

- PowerShell parser checks for changed scripts.
- `scripts/static-contract-audit.ps1 -Json`
- Targeted evidence audit smoke for missing send flags, exposure-once flags, and required manifest step records in `nextActions`.
- `git diff --check`

## Runtime Status

This is evidence tooling progress only. The 1-user pilot remains no-go until real runtime, Telegram, database, M42, M20, and pilot evidence exist.
