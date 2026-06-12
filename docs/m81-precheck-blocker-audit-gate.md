# M81 Precheck Blocker Audit Gate

Status: draft

## Purpose

Prevent evidence audits from passing when the runtime precheck or blocker card still says the evidence folder is not ready for capture.

M79 and M80 aligned the operator handoff around refreshing `RUNTIME-BLOCKERS.md` before runtime capture. M81 makes that handoff enforceable in `scripts/audit-evidence-pack.ps1`.

## Changes

- Default evidence audit and the `runtime-base`, `pre-m42`, `pre-m20`, and `exposure-callback` profiles now fail when `00-runtime-evidence-precheck.json` is missing, invalid, or reports required failures.
- Those same audit paths now require `RUNTIME-BLOCKERS.md`.
- Those same audit paths now fail unless `RUNTIME-BLOCKERS.md` says `PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED`.
- Evidence audit next actions now route precheck/blocker failures to `scripts/update-runtime-blockers.ps1`.
- Static contract audit now guards these evidence-audit requirements.

## Boundary

This is still an evidence gate.

It does not prove runtime command output, Telegram delivery, M42 completion, M20 approval, or pilot readiness. It only prevents a stale or failed precheck from being treated as acceptable evidence context.
