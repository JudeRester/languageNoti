# M16 Implementation Log

Status: in-progress

## 2026-06-12

Weak review answers are now fed back into the next exposure planning pass.

## Goal

Make manual review results affect future exposure order so `unknown` and `unsure` words return before ordinary new or long-unexposed items.

## Completed Work

- `DailyExposurePlannerRunner` now loads recent weak review answers for each active planning user.
- Weak signals are scoped by `reviewSession.userId`.
- Only `unsure` and `unknown` answers are loaded.
- Review answer lookup filters to active vocabulary items.
- Signals are limited to `dailyTargetCount * 2`.
- Multiple answers for the same vocabulary item are deduplicated to the latest answer in the query order.
- Existing `selectNextExposureCandidates` is used before `planExposureBatches`.
- `carryoverEnabled === false` disables review-signal priority input for the user.
- Added scheduler tests for weak review priority and signal deduplication.

## Design Notes

- M16 intentionally keeps `carryoverItems: []` because there is no dedicated carryover persistence table yet.
- The planner still owns batch sizing and allowed-window scheduling.
- The priority selector owns ordering: carryover, weak review, new, then long-unexposed.
- Daily state `carryoverCount` and `backlogCount` are not yet persisted at planning time.

## Not Yet Verified

The local environment still does not expose `node`/`npm` on PATH, so these commands are pending:

- `npm run prisma:generate`
- `npm run build`
- `npm test`
- `npm run prisma:migrate`

## Next Work

1. Persist planning-time `daily_learning_states.target_count`, `carryover_count`, and `backlog_count`.
2. Run full Node/Prisma verification when runtime tools are available.
3. Continue toward an explicit carryover/backlog persistence model if the pilot needs historical backlog inspection.
