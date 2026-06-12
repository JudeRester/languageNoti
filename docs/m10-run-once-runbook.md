# M10 Run Once Runbook

Status: draft

## Goal

Verify the first explicit execution loop without adding cron:

```text
plan once -> send due batches once
```

## Commands

```powershell
npm install
npm run prisma:generate
npm run prisma:migrate
npm run build
npm test
npm run plan:once
npm run send:once
npm run exposure:once
```

The current workspace environment does not expose Node.js/npm, so these commands are pending.

## Expected Evidence

- `npm run plan:once` prints checked users, planned users, created batches, skipped existing batches, and planned words.
- Running `npm run plan:once` twice for the same day reports skipped existing batches on the second run.
- `npm run send:once` sends at most 10 due batches and prints sent/failed/no-due counts.
- `npm run exposure:once` runs planner first, then sender.
- Telegram receives no duplicate message for the same batch.
- DB has `exposure_batches`, `exposure_batch_items`, and `exposure_events` rows for sent batches.

## Current Boundaries

- This is not a recurring scheduler.
- Carryover/backlog selection is not yet included in the runner input.
- Failed batch retry and stale sending lock recovery are not included.
- Use [M33 Scheduler Readiness Decision](./m33-scheduler-readiness-decision.md) before enabling any recurring trigger.
