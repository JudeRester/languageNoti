# M71 Implementation Log

## Goal

Close the gap between MVP gates that require DB evidence and the M37 audit profiles that previously did not require M21 SQL snapshot files.

## Changes

- Added `-RequireDbEvidence` to `scripts/audit-evidence-pack.ps1`.
- Added the `db-evidence` named profile.
- Added DB evidence checks for M21 files `14` through `33`.
- Added DB evidence requirements to `pre-m42` and `pre-m20` profiles.
- Added DB evidence next-action guidance for required audit failures.
- Added `docs/m71-db-evidence-audit.md`.
- Updated M37, M47, M66, M38, README, Verification Gates, and milestone docs through M71.

## Verification

- PowerShell parser check for changed scripts.
- Static contract audit.
- Profile listing includes `db-evidence`.
- Generated evidence-folder audit with `-RequireDbEvidence` fails missing DB files and reports DB next actions.
- JSON audit output exposes DB evidence failures and `nextActions`.

## Boundary

M71 checks presence and non-empty output for captured DB evidence files only.

It does not connect to PostgreSQL, parse SQL row semantics, inspect screenshots, approve M20, or replace human M18/M20/M42 review.

M21 pilot metric files `34` through `37` remain post-pilot metric inputs.
