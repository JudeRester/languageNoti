# M67 Implementation Log

Status: draft

## Goal

Expose the M66 static contract audit in the operator runbooks before runtime capture.

## Changes

- Updated `NEXT-RUNTIME-STEPS.md` prerequisite diagnostics to run `scripts/static-contract-audit.ps1`.
- Updated generated evidence `NEXT-STEPS.md` cards in `scripts/new-evidence-run.ps1`.
- Updated `docs/m49-evidence-next-steps-card.md`.
- Added `docs/m67-static-audit-runbook-surface.md`.

## Verification

- Generated evidence card includes the static contract audit command before runtime precheck.
- Static audit still passes in this workspace.
- Runtime evidence remains not passed without Node/npm/Docker/.env/Telegram evidence.

## Boundary

M67 is runbook surfacing only. It does not replace runtime, Telegram, M20, or pilot evidence.
