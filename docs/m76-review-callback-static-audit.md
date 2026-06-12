# M76 Review Callback Static Audit

Status: draft

## Purpose

Catch drift in the exposure CTA and review callback contracts before collecting runtime evidence.

The MVP review loop must start from a Telegram exposure CTA, stay scoped to the Telegram user who owns the source batch/session, and avoid double-counting repeated taps.

## Behavior

`scripts/static-contract-audit.ps1` now checks:

- `src/exposure/callback-handler.ts`
- `src/exposure/prisma-review-source.ts`
- `src/review/callback-handler.ts`
- `src/review/review-service.ts`
- `src/review/review-repository.ts`
- `src/review/prisma-review-repository.ts`
- `src/bot/grammy-bot.ts`
- `src/app.ts`

Required static contracts:

- exposure callbacks are parsed through the exposure callback parser
- `ex:r:<batchId>` loads sent batch items scoped to the callback Telegram user
- `ex:r:<batchId>` keeps exposure batch item ordering and honors the requested item limit
- review CTA records opened state before starting or reusing review
- review sessions started from exposure CTA keep `sourceExposureBatchId`
- opened-state writes require sent batch ownership and do not overwrite existing `openedAt`
- bot composition passes the review access checker into review callback handling
- review callbacks check Telegram user ownership before hint, answer, or exit actions
- answer callbacks require Telegram message date before response-time recording
- repeated exposure CTA taps reuse or reject an existing source review session
- duplicate answer taps return stale instead of double-counting
- answer persistence carries the answer and transition intent together
- answer-driven advance/complete transitions are not separate service-level repository calls
- source exposure batch unique races reload the existing review session
- Prisma answer persistence records answer, transition, vocabulary update, and daily reviewed count in one transaction
- post-answer vocabulary and daily-state effects are gated behind a successful answer-driven transition

## Boundary

M76 is static triage only.

It does not prove Telegram callback delivery, real message dates, database transactions in PostgreSQL, M18, M20, or pilot readiness.

Those still require tests and real runtime evidence.
