# M77 Implementation Log

## Goal

Make callback smoke evidence a real audit requirement before M42/M20 review.

## Changes

- Added `-RequireCallbackSmoke` to `scripts/audit-evidence-pack.ps1`.
- Updated audit profiles:
  - `pre-m42`
  - `pre-m20`
  - `exposure-callback`
- These profiles now require:
  - `39-exposure-callback-smoke.*`
  - `40-review-callback-smoke.*`
- Added next-action guidance for missing callback evidence.
- Updated `NEXT-RUNTIME-STEPS.md`, generated evidence-folder next steps/checklist, M21, M37, M47, and M48 docs.
- Added `docs/m77-callback-smoke-audit.md`.
- Updated README, Verification Gates, M38, M66, and milestone docs through M77.

## Verification

- PowerShell parser checks pass for changed scripts.
- Audit profile listing shows `RequireCallbackSmoke` in the expected profiles.
- Static contract audit passes with the M77 handoff doc.

## Boundary

M77 checks file presence only.

It does not inspect screenshot contents, prove Telegram callback semantics, query PostgreSQL, replace M18/M20 human review, or make the pilot ready.
