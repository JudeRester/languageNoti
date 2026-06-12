# M76 Implementation Log

## Goal

Guard exposure CTA and review callback safety contracts against static drift before runtime evidence collection.

## Changes

- Added review callback safety checks to `scripts/static-contract-audit.ps1`.
- Static audit now verifies:
  - exposure callbacks are parsed through the exposure parser
  - `ex:r:<batchId>` loads sent batch items scoped to the callback Telegram user
  - review CTA records opened state before starting or reusing review
  - source exposure batch id is carried into review session creation
  - opened-state writes require sent batch ownership and do not overwrite existing `openedAt`
  - `rv:*` callbacks check Telegram user ownership before hint, answer, or exit handling
  - answer callbacks require Telegram message date before response-time recording
  - repeated exposure CTA taps reuse or reject an existing source review session
  - duplicate answer taps are surfaced as stale instead of double-counting
  - answer persistence carries answer and transition intent together
  - Prisma answer persistence keeps answer, transition, vocabulary update, and daily reviewed count in one transaction
- Added `docs/m76-review-callback-static-audit.md`.
- Updated README, Verification Gates, M38, M66, and milestone docs through M76.

## Verification

- Static contract audit passes with the new M76 checks.

## Boundary

M76 is static triage only.

It does not prove Telegram callback delivery, real message dates, PostgreSQL transaction behavior, M18, M20, or pilot readiness.
