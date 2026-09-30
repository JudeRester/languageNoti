# M72 Implementation Log

## Goal

Make post-pilot evidence audit require the M21 metric query files that support M46 final metrics and M6 review.

## Changes

- Added `-RequirePilotMetrics` to `scripts/audit-evidence-pack.ps1`.
- Added M21 pilot metric checks for files `34` through `37`.
- Added `-RequirePilotMetrics` to the `post-pilot` named profile.
- Left `pilot-daily`, `pre-m42`, `pre-m20`, and `db-evidence` without pilot metric requirements.
- Added pilot metric next-action guidance for required audit failures.
- Added `docs/m72-post-pilot-metrics-audit.md`.
- Updated README, NEXT-RUNTIME-STEPS, Verification Gates, M37, M38, M47, M66, and milestone docs through M72.

## Verification

- PowerShell parser check for changed scripts.
- Static contract audit.
- Profile listing shows `post-pilot` requires `RequirePilotMetrics`.
- Generated evidence-folder audit with `-Profile post-pilot -WarnOnly` reports missing pilot metric files.
- JSON audit output exposes pilot metric failures and `nextActions`.

## Boundary

M72 checks presence and non-empty output for captured pilot metric files only.

It does not parse metric correctness, query PostgreSQL, approve the pilot, or replace M46/M6 human review.
