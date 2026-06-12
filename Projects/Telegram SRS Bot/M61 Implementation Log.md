# M61 Implementation Log

Status: draft

## Goal

Persist M60 runtime evidence precheck output in generated evidence folders.

## Changes

- `scripts/new-evidence-run.ps1` now captures M60 precheck text output.
- It also captures M60 precheck JSON output.
- It writes precheck exit codes to `00-runtime-evidence-precheck-exit-codes.txt`.
- `scripts/audit-evidence-pack.ps1` now checks those files as optional triage records.
- Updated M37, M49, and M60 docs.
- Added `docs/m61-evidence-precheck-capture.md`.

## Verification

- Generated evidence folders include the new precheck files.
- The generated precheck files can record failing blocker state without making the evidence pack pass.

## Boundary

M61 does not replace M36 runtime capture, M37 audit, M18 smoke, M42 matrix, M20 decision, or M6 pilot evidence.
