# M18 MVP Smoke Checklist

원 작업 ID: M18

Status: current — verified same-commit qualification completed 2026-07-22; M42 Yellow and M20 GO accepted 2026-07-23

## Goal

Verify the current MVP loop end to end after Node.js, npm, PostgreSQL, and a Telegram sandbox bot are available:

```text
/start -> /add -> plan once -> send once -> exposure callback -> review answer -> next plan priority -> /today
```

Verification records: the original command reconciliation is `evidence/mvp-20260717-142442-m21-reconciliation/M18-RECONCILIATION.md`; the current qualification pack is `evidence/mvp-20260722-011927-de-ko-real-send`. The latter adds clean same-commit plan/send/exposure evidence, real positive Telegram callbacks, live-DB negative callback checks, and zero-required-failure audits. M42 explicitly accepted the remaining cross-run command evidence as Yellow.

## Required Runtime

The Linux workspace now provides:

- Node.js 22.23.1 and npm 10.9.8 through NVM
- PostgreSQL 16.14 through the dedicated `language_noti_app` role
- a configured Telegram sandbox bot token

For a local PostgreSQL setup path, use [M23 Local Runtime Bootstrap](./m23-local-runtime-bootstrap.md).

## Environment

```text
APP_ENV=development
DATABASE_URL=postgresql://language_noti_app:YOUR_PASSWORD@localhost:5432/language_noti?schema=public
TELEGRAM_BOT_TOKEN=<sandbox-bot-token>
```

## Build And DB Gate

```bash
source "$HOME/.nvm/nvm.sh"
source ./scripts/load-env.sh .env
npm ci
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate:deploy
npm run preflight
npm run build
npm test
```

Expected evidence:

- Prisma client generation succeeds.
- Prisma migration succeeds against an empty database.
- Runtime preflight reports `ok: true`.
- TypeScript build succeeds.
- Unit tests pass.
- Evidence checklist items for completed smoke steps are checked before M20 review.

## Seed And Command Smoke

1. Start the bot with `npm run dev`.
2. Send `/start` from the sandbox Telegram account.
3. Add at least 12 words with `/add term - meaning`.
4. Send `/remove <one-added-term>`.
5. Send `/list` and confirm the removed word is hidden from active words.
6. Re-add the removed word with `/add term - meaning` and confirm it returns to `/list`.
7. Send `/settings` and confirm defaults are shown.
8. Send `/settings n 12`, `/settings window 09:00 21:00`, and `/settings pings 2`.
9. Send `/language` and confirm the active target/explanation profile.
10. Send `/today` before planning.

Expected DB evidence:

- `users` has one row for the Telegram user.
- `user_settings` has one row for the user.
- `user_settings.daily_target_count`, `allowed_window_start`, `allowed_window_end`, and `max_pings_per_day` reflect `/settings`.
- `vocabulary_items` has active rows for the added words.
- Removed vocabulary rows use `status = 'archived'`; re-added terms return to `status = 'active'`.
- `/today` returns target count from settings and zero exposure/review counts if no daily state exists yet.

## Plan Once Smoke

```bash
npm run plan:once
```

Expected evidence:

- Output reports checked users, planned users, created batches, skipped existing batches, and planned words.
- `exposure_batches` rows exist for the user's local learning date.
- `exposure_batch_items` rows preserve sequence and term/meaning snapshots.
- `daily_learning_states.target_count` equals the user's daily target.
- `daily_learning_states.carryover_count` and `backlog_count` reflect planning pressure.
- Running `npm run plan:once` again for the same date does not create duplicate batches.

## Send Once Smoke

```bash
./scripts/check-sender-state.sh
npm run send:once
```

Expected evidence:

- Sender state diagnostic has no unexplained stale, duplicate, window, max-pings, or paused-user risk rows before sending.
- Telegram receives one exposure message for each due batch.
- No batch is sent twice.
- Sent batches move to `sent`.
- `telegram_message_id` is stored on sent batches.
- `exposure_events` rows are created for each sent item.
- `vocabulary_items.last_exposed_at` and `exposure_count` are updated.
- `daily_learning_states.exposed_count` increments only after successful send.

## Exposure Callback Smoke

Use the Telegram exposure message buttons.

Read-only path:

1. Tap the read-only button.
2. Confirm the original word-card text remains visible.
3. Confirm only the inline action buttons are removed.
4. Confirm the callback alert says `읽음으로 기록했어요.`.

Expected DB evidence:

- `exposure_events.opened_at` is set for unopened rows in that batch.
- Tapping again does not overwrite existing `opened_at`.
- No `review_sessions` row is created.

Review CTA path:

1. Tap the quick review CTA.
2. Confirm the bot edits the original exposure message into the first Review question.
3. Confirm the source meanings are no longer visible in that message and no separate question reply is created.

4. Unit/integration verification must confirm an edit failure yields only a retry callback alert, no generic reply, and reuse of the same source session on the next tap.
Expected DB evidence:

- `exposure_events.opened_at` is set.
- If opened state cannot be recorded, review does not start.
- One `review_sessions` row exists with `source_exposure_batch_id`.
- Repeated CTA taps reuse or stale-handle the same source batch and do not create duplicate source sessions.

## Review Callback Smoke

1. Tap `Hint` and confirm the full meaning remains hidden.
2. Tap one answer button: `I know it`, `Not sure`, or `Show again`.
3. Confirm the snapshotted meaning is revealed only after the answer.
4. Tap `Next` and continue until summary or stop the session.

Expected evidence:

- Hint updates only the active current sequence.
- `review_session_items.first_interaction_at` is set once.
- `review_answers` has one row per answered sequence.
- Duplicate answer taps do not create duplicate answers.
- Duplicate answer taps do not increment `daily_learning_states.reviewed_count`.
- `response_time_ms` is recorded only from review message timing.
- `vocabulary_items.last_reviewed_at`, `review_count`, and `mistake_count` update according to answer result.
- `rv:*` callback from another Telegram user is rejected as stale.

## Weak Review Priority Smoke

1. Mark at least one word as `Show again` or `Not sure`.
2. Run `npm run plan:once` for the next local learning date or with test data adjusted to the next date.

Expected evidence:

- Recent `unknown` words appear before `unsure` words in the next exposure candidate order.
- Weak review words appear before ordinary new or long-unexposed words.
- Multiple weak answers for the same vocabulary item are treated as one latest signal.

## `/today` State Smoke

Check `/today` at these points:

- before planning
- after `plan:once`
- after `send:once`
- after review answers

Expected evidence:

- Before planning: target comes from settings.
- After planning: target, carryover, and backlog counts come from `daily_learning_states`.
- After send: exposed count increases.
- After review: reviewed count increases when a new answer is recorded.

## Remaining Release Scope

- Preserve both one-date runs as incomplete/revise evidence; restore polling persistence and define seven-date operating coverage before another run.
- Keep the fixed-timezone manual scope; M20 GO does not approve M33 or multi-timezone operation.
- There is no separate carryover/backlog history table.
- Recurring cron scheduling is not part of this runbook.
