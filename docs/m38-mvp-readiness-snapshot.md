# M38 MVP Readiness Snapshot

Status: draft

## Snapshot

As of M38, the MVP is implementation-heavy but not runtime-proven.

Current recommendation:

```text
Do not start the 1-user pilot yet.
Do not enable recurring scheduling.
Next action: run M23 -> M36 -> M18 -> M37 -> M42 -> M20 on a real runtime machine.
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
- local PostgreSQL Docker Compose path
- evidence folder initializer
- sender state diagnostic
- runtime evidence capture wrapper
- evidence pack audit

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

## Recommended Execution Order

On a real runtime machine:

1. Prepare `.env` with sandbox Telegram token and intended local PostgreSQL database.
2. Run M23 local runtime bootstrap.
3. Create an evidence folder with `scripts/new-evidence-run.ps1`.
4. Run M36 runtime evidence capture for non-send gates.
5. Start the bot in a separate terminal.
6. Run the M21/M18 Telegram command smoke.
7. Run M36 again with `-IncludeSend -FailOnSenderRisk`, or manually run `plan:once`, M34 sender-state diagnostic, and `send:once`.
8. Exercise exposure read and review CTA callbacks.
9. Capture SQL snapshots from M21.
10. Run M37 evidence pack audit.
11. Fill `DATA-NOTICE.md`, dry-review or run `STOP-DRILL.md`, and apply `M42-OPERATOR-MATRIX.md`.
12. Fill `SENDER-RECOVERY-NOTE.md` if sender risk was observed.
13. Fill `M20-DECISION.md`.
14. Run the final pre-M20 audit with data notice, decision, and matrix requirements.
15. Apply M20 go/no-go.
16. Only after M20 passes, start the 1-user 7-day pilot.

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

- M23: local runtime bootstrap
- M30: evidence folder initializer
- M36: runtime evidence capture
- M18: smoke checklist
- M34/M35: sender state diagnostic
- M37: evidence pack audit
- M42: pre-M20 operator decision matrix
- M44: operator stop drill
- M45: sender recovery note when needed
- M20: pilot go/no-go gate
- M46: daily pilot log and final metrics after M20 go
- M6: 7-day pilot runbook

## Go/No-Go Summary

Current decision: `no-go`.

Reason:

- Implementation exists, but the required runtime, Telegram, DB, and pilot evidence is missing.
- Dry-run evidence and local diagnostics are useful triage only.
- Ignored local `evidence/` folders must not be treated as passing evidence unless M37 passes against real command output.
