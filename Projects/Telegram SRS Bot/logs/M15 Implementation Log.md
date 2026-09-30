# M15 Implementation Log

Status: in-progress

## 2026-06-12

Exposure interaction callbacks now persist the first opened timestamp for sent exposure events.

## Goal

Record when a user interacts with an exposure notification without turning read-only exposure into a review session.

## Completed Work

- Added `ExposureReviewSource.markBatchOpened`.
- `ex:read:<batchId>` now marks unopened events for that batch with `openedAt`.
- `ex:r:<batchId>` also marks the batch opened before starting/reusing review, because tapping review is an exposure interaction.
- Batch opened writes are scoped to sent batches owned by the callback Telegram user.
- Existing `openedAt` values are not overwritten.
- Read-only callbacks still do not call `ReviewService.startSession`.
- Added handler and Prisma source tests for read/open persistence and stale unauthorized handling.

## Design Notes

- `openedAt` is stored on `exposure_events`, one row per vocabulary item in the sent batch.
- The update is idempotent: `openedAt: null` is required in the update filter, and a valid already-opened batch still returns success.
- Unauthorized, missing, or unsent batches return stale behavior.
- No schema change was needed because `ExposureEvent.openedAt` already existed.

## Not Yet Verified

The local environment still does not expose `node`/`npm` on PATH, so these commands are pending:

- `npm run prisma:generate`
- `npm run build`
- `npm test`
- `npm run prisma:migrate`
- Telegram sandbox callback smoke

## Next Work

1. Run full Node/Prisma verification when runtime tools are available.
2. Add a small operational smoke checklist for exposure CTA/read/review callback flows.
3. Continue toward daily state count persistence for carryover/backlog.
