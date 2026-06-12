# M86 Implementation Log

Status: implemented

## Goal

Make runtime manifest provenance failures directly actionable.

## Changes

- `scripts/audit-evidence-pack.ps1` now maps `runtime manifest commit` failures to a same-commit recapture/recreate action.
- `scripts/audit-evidence-pack.ps1` now maps `runtime manifest evidence path` failures to an exact-folder recapture action.
- `scripts/new-evidence-run.ps1` generated `NEXT-STEPS.md` cards now mention manifest commit/path provenance.
- `scripts/static-contract-audit.ps1` now guards those next-action and generated-card contracts.
- Added `docs/m86-manifest-provenance-next-actions.md`.

## Verification

- PowerShell parser checks for changed scripts.
- `scripts/static-contract-audit.ps1 -Json`
- Generated evidence folder smoke for the manifest provenance note.
- Synthetic audit smoke for commit and evidencePath mismatch `nextActions`.
- `git diff --check`

## Runtime Status

This is evidence tooling progress only. The MVP remains no-go until real runtime, Telegram, database, M42, M20, and pilot evidence exist.
