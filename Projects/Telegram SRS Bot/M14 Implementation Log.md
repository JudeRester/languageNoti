# M14 Implementation Log

Status: in-progress

## 2026-06-12

Review callback safety was added after multi-agent review flagged duplicate sessions and cross-user callback risks.

## Goal

Prevent exposure review duplicate sessions and ensure Telegram review callbacks can only be used by the session owner.

## Completed Work

- Added nullable unique `ReviewSession.sourceExposureBatchId`.
- Linked exposure-sourced review sessions to the source exposure batch id.
- Reused an active non-expired exposure-sourced review session when `ex:r:<batchId>` is tapped again.
- Treated terminal or expired exposure-sourced sessions as stale instead of creating a new session for the same batch.
- Added `ReviewSessionAccessChecker` and wired `rv:*` callbacks through Telegram user ownership checks.
- Connected the production bot composition to `PrismaReviewRepository.isSessionOwnedByTelegramUser`.
- Rejected empty review callback session ids.
- Added tests for exposure idempotency, terminal-source stale handling, ownership mismatch, and Prisma source/ownership queries.

## Design Notes

- PostgreSQL allows many `NULL` values under a unique nullable column, so normal review sessions are not limited.
- Non-null `sourceExposureBatchId` is unique forever. A source exposure batch maps to one review session lifecycle.
- Historical M14 behavior kept the first question as a new reply. This was superseded on 2026-09-07 by source-card edit-only replacement; persisted `questionShownAt` remains the response-time source.
- The callback handler keeps stale messaging generic for ownership failures so leaked callback data does not reveal useful state.

## Not Yet Verified

The local environment still does not expose `node`/`npm` on PATH, so these commands are pending:

- `npm run prisma:generate`
- `npm run build`
- `npm test`
- `npm run prisma:migrate`
- Telegram sandbox callback smoke

## Next Work

1. Generate and run Prisma migration once Node/npm are available.
2. Run Telegram sandbox smoke for exposure CTA, review answer, stale/unauthorized callback, and duplicate tap.
