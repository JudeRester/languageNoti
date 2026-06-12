# M19 Implementation Log

Status: in-progress

## 2026-06-12

Review answer persistence now increments daily reviewed count.

## Goal

Make `/today` and pilot metrics reflect manual review activity after answers are recorded.

## Completed Work

- `PrismaReviewRepository.saveAnswer` now upserts `daily_learning_states` after a new `review_answers` row is created.
- `reviewedCount` increments only for newly saved answers.
- Duplicate and stale answer callbacks do not increment `reviewedCount`.
- The learning date is computed from `answeredAt` using the review session user's timezone.
- Missing daily state rows are created with `reviewedCount: 1`.
- Existing daily state rows update only `reviewedCount`.
- Tests cover stale callbacks, duplicate callbacks, local-date rollover, and missing-settings fallback.
- M18 smoke checklist was updated to remove the reviewed-count known gap.

## Design Notes

- Planning still owns `targetCount`, `carryoverCount`, and `backlogCount`.
- Sender still owns `exposedCount`.
- Review answer persistence owns `reviewedCount`.
- If review happens before planning, `targetCount` falls back to the user's settings daily target when available.

## Not Yet Verified

The local environment still does not expose `node`/`npm` on PATH, so these commands are pending:

- `npm run prisma:generate`
- `npm run build`
- `npm test`
- `npm run prisma:migrate:deploy`

## Next Work

1. Run full Node/Prisma verification when runtime tools are available.
2. Execute the initial Prisma migration against an empty PostgreSQL database.
3. Use the M20 pilot readiness gate before starting the 7-day pilot.
