# M32 Implementation Log

Status: implemented

## 2026-06-12

Clarified the technology stack decision after the stack rationale was questioned.

## Completed Work

- Rewrote `Technical Architecture.md` into a readable current-state source of truth.
- Added explicit rationale for Node.js, TypeScript, grammY, PostgreSQL, Prisma, Vitest, tsx, and Docker Compose PostgreSQL.
- Documented alternatives considered:
  - Python + python-telegram-bot
  - SQLite
  - Web framework first
  - Hosted scheduler first
  - AI-first content generation
- Reconfirmed that the scheduler trigger remains undecided because DB-backed due batch claiming is the correctness boundary.
- Added a readable stack decision addendum to `Decision Log.md`.
- Updated `Implementation Plan.md` so it no longer presents Telegraf as an active equal option.

## Decision

Keep the current MVP stack:

- Node.js 22+
- TypeScript
- grammY
- PostgreSQL 16
- Prisma
- Vitest
- tsx
- Docker Compose PostgreSQL for local runtime

This stack is justified by the MVP's main risks:

- duplicate Telegram sends
- recovery after partial send failures
- local-date learning state
- review callback/session ownership
- queryable pilot evidence

## Multi-Agent Review

An explorer agent confirmed that the stack was already documented, but the rationale needed a clearer source of truth and older references to `Telegraf`/scheduler choices could confuse future planning.

## Verification

Documentation-only milestone.

Runtime evidence is still pending until Node.js, npm, Docker/PostgreSQL, and a Telegram sandbox bot are available.

## Follow-up

1. Keep scheduler trigger selection deferred until the `claim -> send -> record` path is runtime-proven.
2. Do not add a web dashboard or AI content generation before the Telegram learning loop is proven.
3. Use the updated `Technical Architecture.md` as the source of truth for stack rationale in future milestone reviews.
