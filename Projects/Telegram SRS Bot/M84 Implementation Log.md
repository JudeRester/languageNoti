# M84 Implementation Log

Status: implemented

## Goal

Align manual runtime commands with the M82 manifest-backed evidence contract.

## Changes

- `NEXT-RUNTIME-STEPS.md` now labels manual send and exposure-once commands as diagnostic-only.
- `NEXT-RUNTIME-STEPS.md` and generated `NEXT-STEPS.md` now use one callback/pre-M42 capture command with both `-IncludeSend` and `-IncludeExposureOnce`.
- `docs/m21-runtime-evidence-queries.md` now says Tee-Object commands do not replace manifest-backed capture for `-RequireSend`, `-RequireExposureOnce`, `pre-m42`, `pre-m20`, or `exposure-callback`.
- `docs/m37-evidence-pack-audit.md` now documents `includeSend: true` and send manifest step requirements.
- `docs/m77-callback-smoke-audit.md` no longer treats manual `npm run exposure:once` output as profile-passing evidence.
- `scripts/static-contract-audit.ps1` now guards the manual-command caveats.
- Added `docs/m84-manual-command-manifest-alignment.md`.

## Verification

- PowerShell parser check for `scripts/static-contract-audit.ps1`.
- `scripts/static-contract-audit.ps1 -Json`
- Generated evidence folder smoke to inspect `NEXT-STEPS.md`.
- Dry-run capture smoke for combined `-IncludeSend -IncludeExposureOnce` manifest shape.
- `git diff --check`

## Runtime Status

This is documentation and static guardrail progress only. The MVP remains no-go until real runtime, Telegram, database, M42, M20, and pilot evidence exist.
