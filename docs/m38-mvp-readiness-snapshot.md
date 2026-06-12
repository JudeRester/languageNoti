# M38 MVP Readiness Snapshot

Status: updated through M81

## Snapshot

As of M81, the MVP is implementation-heavy but not runtime-proven.

Current recommendation:

```text
Do not start the 1-user pilot yet.
Do not enable recurring scheduling.
Next action: refresh RUNTIME-BLOCKERS.md on a real runtime machine until it has no required failures, then run M23 -> M36 -> M18 -> M37 -> M42 -> M20.
```

For the shortest copy-ready command path, use [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md).

## Implemented Surface

The current repo includes:

- Telegram bot command wiring for the MVP command surface
- user/settings/vocabulary persistence adapters
- `/settings` for N/day, allowed window, and max pings/day
- `/remove` archive flow and re-add behavior
- exposure planning and batch persistence
- send-once sender path with DB claim/lock owner guards
- exposure read and review CTA callbacks
- review session/answer persistence
- daily state counters
- carryover/backlog and weak review priority logic
- runtime preflight and local prerequisite diagnostics
- static bot command surface guardrail
- static planner/default settings policy guardrail
- static sender unrecorded-outcome safety guardrail
- static exposure CTA and review callback safety guardrail
- local PostgreSQL Docker Compose path
- evidence folder initializer
- runtime evidence precheck
- generated runtime blocker handoff card
- runtime blocker refresh command and blocker source summary
- runtime precheck next-step output aligned with blocker refresh before capture
- evidence audit gate for passed runtime precheck and blocker-card status
- sender state diagnostic
- runtime evidence capture wrapper
- evidence pack audit, named profiles, precheck summaries, blocker-card checks, required-failure next actions, DB evidence file checks, callback smoke file checks, and post-pilot metric file checks
- operator-facing M42/M20 callback evidence alignment for exposure-once and callback smoke review

## Not Proven Yet

The following evidence is still missing:

- Node.js/npm runtime command output for the tested commit
- `npm install`
- Prisma validate/generate/migrate deploy against the intended PostgreSQL database
- `npm run preflight` with `"ok": true`
- `npm run build`
- `npm test`
- Telegram sandbox command smoke
- `plan:once` and `send:once` evidence against a real database and sandbox bot
- sender state diagnostic output from the target DB
- exposure read callback evidence
- exposure review CTA evidence
- review answer callback evidence
- weak review priority runtime evidence
- M20 go/no-go decision
- 7-day pilot metrics for MVP completion after the pilot

## Current Blocker

This workspace cannot produce the required runtime evidence because these tools are not on PATH:

- Node.js
- npm
- Docker
- host `psql`

This is not a design blocker. It is an execution-environment blocker.

`scripts/runtime-evidence-precheck.ps1`, `scripts/update-runtime-blockers.ps1`, and generated `RUNTIME-BLOCKERS.md` now give the exact required fixes for the current machine. They are still triage only.

## Recommended Execution Order

On a real runtime machine:

1. Run `scripts/runtime-evidence-precheck.ps1`.
2. Create an evidence folder with `scripts/new-evidence-run.ps1`.
3. Fix required failures, then run `scripts/update-runtime-blockers.ps1 -EvidencePath <evidence folder>` until `RUNTIME-BLOCKERS.md` says `PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED`.
4. Prepare `.env` with sandbox Telegram token and intended local PostgreSQL database.
5. Run M23 local runtime bootstrap.
6. Run M36 runtime evidence capture for non-send gates.
7. Start the bot in a separate terminal.
8. Run the M21/M18 Telegram command smoke.
9. Run M36 again with `-IncludeSend -FailOnSenderRisk`, or manually run `plan:once`, M34 sender-state diagnostic, and `send:once`.
10. Exercise exposure read and review CTA callbacks.
11. Capture SQL snapshots from M21.
12. Run M37 evidence pack audit.
13. Fill `DATA-NOTICE.md`, dry-review or run `STOP-DRILL.md`, and apply `M42-OPERATOR-MATRIX.md`.
14. Fill `SENDER-RECOVERY-NOTE.md` if sender risk was observed.
15. Fill `M20-DECISION.md`.
16. Run the final pre-M20 audit with data notice, decision, and matrix requirements.
17. Apply M20 go/no-go.
18. Only after M20 passes, start the 1-user 7-day pilot.

## Recurring Scheduler Position

Recurring scheduling remains no-go.

Use manual `plan:once` and `send:once` until:

- M18 passes
- M20 passes
- M33 scheduler readiness is accepted with evidence
- stale `sending` lock recovery policy is accepted
- failed/retry policy is accepted

## Evidence Toolchain

Use these tools in order:

Triage and handoff helpers do not prove runtime readiness.

- M23: local runtime bootstrap
- M30: evidence folder initializer
- M36: runtime evidence capture
- M18: smoke checklist
- M34/M35: sender state diagnostic
- M37: evidence pack audit
- M42: pre-M20 operator decision matrix
- M44: operator stop drill
- M45: sender recovery note when needed
- M49: generated evidence next-steps card
- M60: runtime evidence precheck
- M61: precheck capture in evidence folders
- M62: precheck audit summary
- M63: precheck action hints
- M64: generated runtime blocker card
- M66: static contract audit
- M67: static audit runbook surface
- M68: initial migration static guardrail
- M69: static audit summary in evidence audit
- M70: evidence audit next actions for required failures
- M71: DB evidence audit checks for M21 snapshots
- M72: post-pilot metrics audit checks for M21 metric files
- M73: static bot command surface audit
- M74: static planner/default settings policy audit
- M75: static sender safety audit
- M76: static review callback safety audit
- M77: callback smoke evidence audit
- M78: operator callback evidence alignment
- M79: runtime blocker refresh and source summary
- M80: precheck refresh handoff alignment
- M81: precheck blocker audit gate
- M20: pilot go/no-go gate
- M46: daily pilot log and final metrics after M20 go
- M6: 7-day pilot runbook

## Go/No-Go Summary

Current decision: `no-go`.

Reason:

- Implementation exists, but the required runtime, Telegram, DB, and pilot evidence is missing.
- Dry-run evidence and local diagnostics are useful triage only.
- Ignored local `evidence/` folders must not be treated as passing evidence unless M37 passes against real command output.
