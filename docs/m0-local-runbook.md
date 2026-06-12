# M0 Local Runbook

Status: draft

## Current Environment Note

This workspace currently does not expose `node` or `npm` on PATH.
The scaffold is written so it can be verified once Node.js is installed or provided by the runtime.

## Expected Setup

```powershell
npm install
npm run build
npm test
```

## Prisma Setup

```powershell
Copy-Item .env.example .env
npm run prisma:generate
npm run prisma:migrate
```

## M0 Gate Evidence To Collect

- `npm run build` succeeds.
- `npm test` succeeds.
- `npm run prisma:migrate` succeeds against an empty PostgreSQL database.
- Unique constraints exist for:
  - `users.telegram_user_id`
  - `vocabulary_items.user_id + term`
  - `exposure_batches.idempotency_key`
  - `daily_learning_states.user_id + learning_date`
  - `review_answers.review_session_id + sequence`
- KST date boundary tests pass.
- Telegram send wrapper classifies blocked and rate-limited errors.

## M0 Contract Notes

- `learning_date` is a user-local calendar date and is stored as PostgreSQL `date`.
- `scheduled_for` and operational timestamps are UTC instants and use timestamptz.
- v0.1 supports normal same-day allowed windows only, such as `09:00~21:00`.
- Allowed window start is inclusive and end is exclusive.
- `node-cron` should only wake the worker; DB status and idempotency decide what is actually sent.
- The first implementation is optimized for `Asia/Seoul` and UTC boundary correctness. Broader DST-heavy timezone support can introduce luxon or Temporal later.
