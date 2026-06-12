# M80 Precheck Refresh Handoff Alignment

Status: draft

## Purpose

Align `scripts/runtime-evidence-precheck.ps1` with the M79 blocker refresh flow.

M79 added `scripts/update-runtime-blockers.ps1`, but the precheck command still pointed operators from evidence-folder creation directly to runtime capture. M80 makes the precheck itself require the refresh script and print the refresh command before capture.

## Changes

- Runtime precheck now checks that `scripts/update-runtime-blockers.ps1` exists.
- Runtime precheck JSON `nextCommands` now includes:
  - `new-evidence-run.ps1`
  - `update-runtime-blockers.ps1`
  - `capture-runtime-evidence.ps1`
- Runtime precheck text output now tells the operator to refresh `RUNTIME-BLOCKERS.md` and continue only after it says `PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED`.
- Fresh and refreshed `RUNTIME-BLOCKERS.md` cards both include precheck text/JSON exit codes.
- Fresh and refreshed cards both use the same `Next Valid Command` gate.
- Static contract audit now checks the precheck handoff output for this ordering.

The canonical runtime env file is `.env`. Custom env paths are supported by `runtime-evidence-precheck.ps1 -EnvPath` and `update-runtime-blockers.ps1 -EnvPath`; pass the same path to both commands.

## Boundary

This is handoff alignment only.

It does not prove Node/npm/PostgreSQL/Telegram runtime evidence, M42 completion, M20 approval, or pilot readiness.
