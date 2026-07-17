# M7 Persistence Runbook

Status: historical slice — superseded by Gates A-B

## Goal

Verify that the basic Telegram command loop uses Prisma/PostgreSQL persistence instead of in-memory repositories.

## Required Runtime

Node.js, npm, and PostgreSQL are now available in the Linux workspace. This file preserves the original persistence-slice smoke; use [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md) and [Verification Gates](../Projects/Telegram%20SRS%20Bot/Verification%20Gates.md) for current execution and status.

## Commands

```bash
source "$HOME/.nvm/nvm.sh"
source ./scripts/load-env.sh .env
npm ci
npm run prisma:generate
npm run prisma:migrate:deploy
npm run build
npm test
```

## Environment

```text
APP_ENV=development
DATABASE_URL=postgresql://language_noti_app:YOUR_PASSWORD@localhost:5432/language_noti?schema=public
TELEGRAM_BOT_TOKEN=<pilot-bot-token>
```

## Manual Smoke

1. Start the bot with `npm run dev`.
2. Send `/start` from the pilot Telegram account.
3. Send `/add inevitable - 피할 수 없는`.
4. Send `/add inevitable - 불가피한` and confirm it is reported as duplicate.
5. Send `/list` and confirm one active vocabulary item is shown.
6. Send `/today` and confirm zero daily counts are shown without an existing daily state row.
7. Send `/pause`, then `/today`, and confirm the status is paused.
8. Send `/resume`, then `/today`, and confirm the status is active.

## Database Evidence

- `users.telegram_user_id` exists as a string.
- `user_settings.user_id` exists for the user.
- `vocabulary_items.normalized_term` stores normalized lower-case input.
- `vocabulary_items` has only one row for the duplicate term under the same user.
- Another user can add the same normalized term independently.
- `users.status` changes to `paused` and back to `active`.

## Historical Slice Boundaries

These were boundaries of M7 when written. Planner, sender, Review persistence, and callback adapters were implemented later and are tracked by Gates C-G.
