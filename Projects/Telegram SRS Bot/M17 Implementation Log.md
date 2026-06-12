# M17 Implementation Log

Status: in-progress

## 2026-06-12

Daily planning now writes planning-time daily learning state counts.

## Goal

Make `/today` and pilot metrics see the current planning target, carryover pressure, and backlog pressure before exposure messages are actually sent.

## Completed Work

- `DailyExposurePlannerRunner` upserts `daily_learning_states` for each active user with vocabulary.
- Planning writes `targetCount` from user settings.
- Planning writes `carryoverCount` from active carryover candidates plus capacity-limited plan carryover.
- Planning writes `backlogCount` from priority selector backlog plus planner backlog.
- Planning creates missing daily state rows with `exposedCount: 0` and `reviewedCount: 0`.
- Planning updates existing daily state rows without resetting `exposedCount` or `reviewedCount`.
- Added scheduler tests for daily state upsert shape and count preservation.

## Design Notes

- Sender remains responsible for incrementing `exposedCount` after actual Telegram send success.
- Review answer persistence remains responsible for answer rows and vocabulary review counters.
- M17 does not add a separate carryover/backlog history table.
- Users with no active vocabulary are still skipped.

## Not Yet Verified

The local environment still does not expose `node`/`npm` on PATH, so these commands are pending:

- `npm run prisma:generate`
- `npm run build`
- `npm test`
- `npm run prisma:migrate`

## Next Work

1. Run full Node/Prisma verification when runtime tools are available.
2. Add an operational smoke checklist for `/today` before and after plan/send/review.
3. Continue toward pilot readiness cleanup and documentation.
