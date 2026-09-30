# M85 Implementation Log

Status: implemented

## Goal

Tie runtime capture manifests to the intended evidence folder and commit.

## Changes

- `scripts/capture-runtime-evidence.ps1` now records the current git commit in `runtime-capture-manifest.json`.
- `scripts/audit-evidence-pack.ps1` now fails when the manifest commit is missing, malformed, or different from `commit.txt`.
- `scripts/audit-evidence-pack.ps1` now fails when the manifest `evidencePath` does not match the audited evidence folder.
- `scripts/static-contract-audit.ps1` now guards the capture and audit provenance checks.
- Added `docs/m85-runtime-manifest-provenance.md`.
- Updated M36, M37, M66, README, and MVP milestone notes.

## Verification

- PowerShell parser checks for changed scripts.
- `scripts/static-contract-audit.ps1 -Json`
- Synthetic evidence audit smoke for mismatched manifest commit.
- Synthetic evidence audit smoke for mismatched manifest evidence path.
- Dry-run capture smoke for manifest commit field.
- `git diff --check`

## Runtime Status

This is evidence tooling progress only. The MVP remains no-go until real runtime, Telegram, database, M42, M20, and pilot evidence exist.
