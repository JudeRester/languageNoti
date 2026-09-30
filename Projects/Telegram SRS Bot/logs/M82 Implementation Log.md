# M82 Implementation Log

Status: implemented

## Goal

Tighten exposure callback evidence by requiring the runtime capture manifest to prove that required runtime steps were actually captured.

## Changes

- `scripts/audit-evidence-pack.ps1` now checks required step records in `runtime-capture-manifest.json`.
- `-RequireExposureOnce` now fails when `38-exposure-once.txt` exists but the manifest does not record both `includeExposureOnce: true` and a passing `exposure once -> 38-exposure-once.txt` step.
- `-RequireSend` now requires matching manifest step records for send evidence files.
- `scripts/static-contract-audit.ps1` now guards the audit/manifest linkage.
- Added `docs/m82-exposure-once-manifest-audit.md`.
- Updated M36, M37, M66, README, and MVP milestone notes.

## Verification

- PowerShell parser checks for changed scripts.
- `scripts/static-contract-audit.ps1 -Json`
- Targeted M82 evidence audit smoke for missing and present `includeExposureOnce`.
- `git diff --check`

## Runtime Status

This is still repository/evidence tooling progress only. Real MVP runtime evidence still requires Node.js, npm, Docker/PostgreSQL, network access, and a Telegram sandbox token on a runtime-capable machine.
