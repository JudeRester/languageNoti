# M60 Implementation Log

Status: draft

## Goal

Add a short runtime evidence precheck command before operators create or fill an evidence pack.

## Changes

- Added `scripts/runtime-evidence-precheck.ps1`.
- The precheck checks clean git state, required evidence scripts, evidence gitignore, and `preflight-diagnostics.ps1` results.
- Added `-Json` output for machine-readable summaries.
- Updated runtime entrypoint docs and generated evidence next-step cards to run the precheck first.
- Added `docs/m60-runtime-evidence-precheck.md`.

## Verification

- PowerShell parser check passes for the new script.
- In this workspace, the precheck correctly fails because the worktree is dirty during M60 work and Node.js/npm/Docker/.env are missing.
- JSON mode returns the same failing checks in machine-readable form.

## Boundary

M60 does not make runtime evidence pass.

It only reduces wasted runtime attempts by surfacing blockers before M36 capture.
