# M7 Persistence Runbook

Status: draft

## Goal

Verify that the basic Telegram command loop uses Prisma/PostgreSQL persistence instead of in-memory repositories.

## Required Runtime

The current workspace environment does not expose Node.js/npm.
Run this checklist after Node.js, npm, and PostgreSQL are available.

## Commands

```bash
npm install
npm run prisma:generate
npm run prisma:migrate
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

## Known Gaps

- This slice does not yet plan exposure batches from DB vocabulary.
- This slice does not yet send scheduled Telegram exposure messages.
- Planner/Sender adapter needs a planned batch item persistence decision before implementation.
- Review adapter needs session item ordering and hint/first-interaction persistence decisions.
