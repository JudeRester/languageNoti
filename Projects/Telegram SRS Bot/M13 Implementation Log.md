# M13 Implementation Log

Status: in-progress

## 2026-06-12

Exposure-to-review callback wiring was added as the next MVP slice.

## Goal

Let a user tap the exposure message review CTA and start a short, DB-backed review session from the exact sent batch items.

## Completed Work

- Added `ex:r:<batchId>` and `ex:read:<batchId>` callback parsing.
- Added `PrismaExposureReviewSource` to load ordered sent batch items for review.
- Scoped exposure batch review lookup by Telegram user id.
- Added a pure exposure callback handler.
- Routed exposure callbacks before review callbacks in the grammY bot.
- Sent the first review question as a new reply so response-time measurement uses the review question message date, not the older exposure message date.
- Acknowledged Telegram callback queries before DB-backed callback work starts.
- Cleaned review question/summary/stale copy to valid ASCII text for the callback path.
- Added unit tests for parser, handler, and Prisma review source behavior.

## Design Notes

- `ex:r` starts a 3-item review session, even though normal review sessions still default to 5 items.
- `ex:read` currently acknowledges read-only intent but does not yet persist opened/read state.
- Duplicate `ex:r` taps can still create multiple review sessions. This needs an idempotency slice, likely with a source exposure batch key on review sessions.
- `rv:*` callbacks are still authorized by session id only. A follow-up slice should validate the callback sender against the session owner.

## Not Yet Verified

The local environment still does not expose `node`/`npm` on PATH, so these commands are pending:

- `npm run prisma:generate`
- `npm run build`
- `npm test`
- `npm run prisma:migrate`
- Telegram sandbox callback smoke

## Next Work

1. Add review callback ownership checks for `rv:*`.
2. Add idempotency for `ex:r:<batchId>` so repeated taps reuse or reject an existing session.
3. Persist read/open state for `ex:read:<batchId>`.
4. Run the full Node/Prisma verification gate once runtime tools are available.
