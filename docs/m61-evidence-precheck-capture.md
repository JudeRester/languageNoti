# M61 Evidence Precheck Capture

Status: draft

## Purpose

Keep the M60 runtime evidence precheck output inside each generated evidence folder.

The precheck is not runtime evidence, but it is useful context for why an evidence run was or was not ready to proceed.

## Behavior

`scripts/new-evidence-run.ps1` now captures:

- `00-runtime-evidence-precheck.txt`
- `00-runtime-evidence-precheck.json`
- `00-runtime-evidence-precheck-exit-codes.txt`

These files are captured before the existing `00-preflight-diagnostics.*` files.

If the precheck fails, the evidence folder is still created and the exit codes are recorded. This keeps blocker evidence available without making the evidence pack pass.

`scripts/audit-evidence-pack.ps1` checks these files as optional triage records.

After M62, the audit also summarizes the precheck JSON as optional blocker context. This summary is not pass evidence.

After M64, new evidence folders also include `RUNTIME-BLOCKERS.md`, a generated handoff card derived from the precheck JSON.

## Boundary

M61 does not make runtime evidence pass.

It only preserves the pre-capture blocker summary created by M60.
