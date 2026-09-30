# M21 Runtime Evidence Queries

원 작업 ID: M21

Status: active — Linux/Bash

## Goal

Provide copy-ready commands and SQL queries for collecting M18 smoke and M20 pilot-readiness evidence from the current Linux, PostgreSQL, and Telegram sandbox runtime.

Use this document during runtime verification. Save command output and query output into the M20 evidence pack.

If local PostgreSQL is not ready yet, start with [M23 Local Runtime Bootstrap](./m23-local-runtime-bootstrap.md).

CI now runs the core non-Telegram runtime gates. Use CI output as supporting evidence, then still run the Telegram sandbox smoke checks manually.

Before collecting evidence on a local machine, run:

```bash
./scripts/preflight-diagnostics.sh
```

This diagnostic only identifies missing local prerequisites. Do not treat it as M21 evidence that migrations, Prisma model checks, build, tests, or Telegram smoke have passed.

## Assumptions

- Bash shell
- PostgreSQL reachable through `DATABASE_URL`
- PostgreSQL 16 client `psql` is available on PATH
- Docker may provide PostgreSQL, but evidence commands still use `DATABASE_URL` and host `psql`
- One sandbox Telegram user is used for verification
- Runtime secrets are never committed

## Evidence Folder

Create one local evidence folder per verification run:

```bash
./scripts/new-evidence-run.sh
```

The script prints the created folder path. Use that path as `$evidence` for the rest of this document:

```bash
evidence="evidence/mvp-YYYYMMDD-HHMMSS"
```

Do not commit evidence files if they contain Telegram ids, message ids, DB URLs, screenshots, or other pilot data.

The initializer writes commit metadata, git status, diagnostics output, and a checklist template. Diagnostics are still prerequisite triage only; the runtime commands below remain required evidence.

## Runtime Gate Commands

For a wrapper that captures the repeatable command outputs below, use [M36 Runtime Evidence Capture](./runtime-evidence-capture.md).

After M82, profile-passing M37 evidence for send or exposure-once paths must come from `capture-runtime-evidence.sh` so `runtime-capture-manifest.json` records the matching `includeSend` or `includeExposureOnce` flag and non-skipped zero-exit step records. The tee commands below are useful for manual diagnosis and SQL context, but they do not replace the manifest-backed capture when `--require-send`, `--require-exposure-once`, `pre-m42`, `pre-m20`, or `exposure-callback` is used.

Run these first:

```bash
source "$HOME/.nvm/nvm.sh"
source ./scripts/load-env.sh .env
npm ci 2>&1 | tee "$evidence/01-npm-install.txt"
npm run prisma:validate 2>&1 | tee "$evidence/02-prisma-validate.txt"
npm run prisma:generate 2>&1 | tee "$evidence/03-prisma-generate.txt"
npm run prisma:migrate:deploy 2>&1 | tee "$evidence/04-prisma-migrate-deploy.txt"
npm run preflight 2>&1 | tee "$evidence/05-preflight.txt"
npm run build 2>&1 | tee "$evidence/06-build.txt"
npm test 2>&1 | tee "$evidence/07-test.txt"
```

The committed `package-lock.json` and `npm ci` are required for reproducible evidence.

Pass evidence:

- Every command exits 0.
- Prisma migration deploy applies or confirms the committed migration files.
- Preflight reports `"ok": true`.
- Preflight reports `telegramBotTokenLooksValid: true`, `app.created: true`, no missing tables/enums, no failed model checks, and zero unresolved migrations.
- Build and tests do not require a real Telegram send.

Fail evidence:

- Any command exits nonzero.
- Prisma migration changes an unintended database.
- `prisma migrate dev` is used against pilot data instead of `prisma migrate deploy`.
- Preflight reports missing tables, missing enums, or no finished migration.
- Preflight reports a placeholder/malformed Telegram token, failed model check, or unresolved migration.
- Build or test requires production secrets.

## Command Smoke Output

Start the bot in a separate terminal:

```bash
npm run dev 2>&1 | tee "$evidence/08-bot-dev.txt"
```

From Telegram, run:

```text
/start
/add inevitable - impossible to avoid
/add subtle - not obvious
/add maintain - keep going
/remove subtle
/list
/add subtle - not obvious
/settings
/settings n 12
/settings window 09:00 21:00
/settings pings 2
/today
/pause
/resume
```

Run the settings commands before `plan:once`. `/settings` changes affect the next planning run and do not replan already scheduled batches.

Save screenshots or redacted logs:

```text
09-telegram-command-smoke.png
10-telegram-settings-remove-pause.png
```

## Plan And Send Output

Run planning:

```bash
npm run plan:once 2>&1 | tee "$evidence/11-plan-once.txt"
```

Run sending:

```bash
./scripts/check-sender-state.sh --output "$evidence/12-sender-state-before-send.txt"
npm run send:once 2>&1 | tee "$evidence/13-send-once.txt"
```

The M36 capture wrapper uses this no-conflict numbering for opt-in send capture:

- `11-plan-once.txt`
- `12-sender-state-before-send.txt`
- `13-send-once.txt`

Recurring scheduling is not part of this evidence pack. Use [M33 Scheduler Readiness Decision](./scheduler-readiness-decision.md) before enabling any recurring trigger.

Optional combined run:

```bash
npm run exposure:once 2>&1 | tee "$evidence/38-exposure-once.txt"
```

Pass evidence:

- `plan:once` output reports checked users and planned or skipped batches.
- Re-running `plan:once` for the same local date reports skipped existing batches instead of creating duplicates.
- `send:once` sends due batches and reports sent/failed/no-due counts.
- Re-running `send:once` does not resend already sent batches.
- `check-sender-state.sh` output is captured before sending and investigated if risk rows appear.

## psql Setup

Use the same `DATABASE_URL` as the app:

```bash
source ./scripts/load-env.sh .env
psql "$PSQL_DATABASE_URL" -c "select now();" 2>&1 | tee "$evidence/14-db-connect.txt"
```

If this fails, stop verification before any pilot send.

Docker users use the same commands because the optional Compose service publishes PostgreSQL through the configured `DATABASE_URL`.

## Core State Snapshot

Save all snapshots after `/start`, after `plan:once`, after `send:once`, and after review.

Users and settings:

```bash
psql "$PSQL_DATABASE_URL" -c "select id, telegram_user_id, username, first_name, timezone, status, created_at, updated_at from users order by created_at desc limit 5;" 2>&1 | tee "$evidence/15-users.txt"
psql "$PSQL_DATABASE_URL" -c "select user_id, daily_target_count, allowed_window_start, allowed_window_end, max_pings_per_day, batch_size_mode, batch_size_override, min_ping_interval_minutes, carryover_enabled from user_settings order by updated_at desc limit 5;" 2>&1 | tee "$evidence/16-user-settings.txt"
```

Vocabulary:

```bash
psql "$PSQL_DATABASE_URL" -c "select user_id, term, normalized_term, status, exposure_count, review_count, mistake_count, last_exposed_at, last_reviewed_at from vocabulary_items order by created_at desc limit 50;" 2>&1 | tee "$evidence/17-vocabulary.txt"
```

Daily state:

```bash
psql "$PSQL_DATABASE_URL" -c "select user_id, learning_date, target_count, exposed_count, reviewed_count, carryover_count, backlog_count, created_at, updated_at from daily_learning_states order by learning_date desc, updated_at desc;" 2>&1 | tee "$evidence/18-daily-state.txt"
```

## Planning Evidence

Exposure batches:

```bash
psql "$PSQL_DATABASE_URL" -c "select id, user_id, learning_date, scheduled_for, scheduled_local_time, status, item_count, idempotency_key, planned_allowed_window_start, planned_allowed_window_end, planned_max_pings_per_day, sent_at, telegram_message_id, attempt_count, last_error from exposure_batches order by scheduled_for desc, created_at desc limit 50;" 2>&1 | tee "$evidence/19-exposure-batches.txt"
```

Batch items:

```bash
psql "$PSQL_DATABASE_URL" -c "select batch_id, sequence, vocabulary_item_id, source, term_snapshot, meaning_snapshot from exposure_batch_items order by batch_id, sequence limit 100;" 2>&1 | tee "$evidence/20-exposure-batch-items.txt"
```

Duplicate planning check:

```bash
psql "$PSQL_DATABASE_URL" -c "select idempotency_key, count(*) as count from exposure_batches group by idempotency_key having count(*) > 1;" 2>&1 | tee "$evidence/21-duplicate-batches.txt"
```

Pass evidence:

- `21-duplicate-batches.txt` has zero rows.
- Batch item sequence starts at 1 and has no gaps per batch.
- `daily_learning_states.target_count` matches settings.

## Sending Evidence

Exposure events:

```bash
psql "$PSQL_DATABASE_URL" -c "select batch_id, sequence, vocabulary_item_id, status, sent_at, opened_at, telegram_message_id from exposure_events order by sent_at desc nulls last, created_at desc limit 100;" 2>&1 | tee "$evidence/22-exposure-events.txt"
```

Duplicate send check:

```bash
psql "$PSQL_DATABASE_URL" -c "select id, user_id, learning_date, status, sent_at, telegram_message_id, attempt_count from exposure_batches where status = 'sent' order by sent_at desc;" 2>&1 | tee "$evidence/23-sent-batches.txt"
psql "$PSQL_DATABASE_URL" -c "select telegram_message_id, count(*) as count from exposure_batches where telegram_message_id is not null group by telegram_message_id having count(*) > 1;" 2>&1 | tee "$evidence/24-duplicate-telegram-message-ids.txt"
```

Allowed-window check:

```bash
psql "$PSQL_DATABASE_URL" -c "select b.id, b.learning_date, b.scheduled_local_time, s.allowed_window_start as policy_start, s.allowed_window_end as policy_end, b.status from exposure_batches b join user_settings s on s.user_id = b.user_id where b.status in ('scheduled', 'sending') and (b.scheduled_local_time < s.allowed_window_start or b.scheduled_local_time > s.allowed_window_end) union all select b.id, b.learning_date, b.scheduled_local_time, b.planned_allowed_window_start, b.planned_allowed_window_end, b.status from exposure_batches b where b.status = 'sent' and b.planned_allowed_window_start is not null and b.planned_allowed_window_end is not null and (b.scheduled_local_time < b.planned_allowed_window_start or b.scheduled_local_time > b.planned_allowed_window_end) order by learning_date desc;" 2>&1 | tee "$evidence/25-window-violations.txt"
```

Max-pings check:

```bash
psql "$PSQL_DATABASE_URL" -c "select b.user_id, b.learning_date, count(*) as snapshotted_sent_count, max(b.planned_max_pings_per_day) as planned_max_pings_per_day from exposure_batches b where b.status = 'sent' and b.planned_max_pings_per_day is not null group by b.user_id, b.learning_date having count(*) > max(b.planned_max_pings_per_day) order by b.learning_date desc;" 2>&1 | tee "$evidence/26-max-pings-violations.txt"
```

Pass evidence:

- `24-duplicate-telegram-message-ids.txt` has zero rows.
- `25-window-violations.txt` has zero rows.
- `26-max-pings-violations.txt` has zero rows.
- `daily_learning_states.exposed_count` increments only after successful send.

Historical sent rows created before the policy-snapshot migration may have null snapshot fields. They are listed by `check-sender-state.sh` for provenance review but are not reclassified against mutable current settings.

## Exposure Callback Evidence

Opened events:

```bash
psql "$PSQL_DATABASE_URL" -c "select batch_id, count(*) as item_count, count(opened_at) as opened_count, min(opened_at) as first_opened_at, max(opened_at) as last_opened_at from exposure_events group by batch_id order by last_opened_at desc nulls last;" 2>&1 | tee "$evidence/27-opened-events.txt"
```

Pass evidence:

- Read-only callbacks set `opened_at`.
- Repeated read-only callbacks do not create review sessions.
- Review CTA callbacks set `opened_at` before starting or resuming review.

Save Telegram screenshots or redacted logs as:

- `39-exposure-callback-smoke.png` or `.txt`

## Review Evidence

Review sessions:

```bash
psql "$PSQL_DATABASE_URL" -c "select id, user_id, source_exposure_batch_id, status, item_count, current_sequence, started_at, ended_at, expires_at, last_interaction_at, telegram_message_id from review_sessions order by started_at desc limit 50;" 2>&1 | tee "$evidence/28-review-sessions.txt"
```

Review items and answers:

```bash
psql "$PSQL_DATABASE_URL" -c "select review_session_id, sequence, vocabulary_item_id, hint_used, first_interaction_at, term_snapshot, meaning_snapshot from review_session_items order by review_session_id, sequence limit 100;" 2>&1 | tee "$evidence/29-review-items.txt"
psql "$PSQL_DATABASE_URL" -c "select review_session_id, sequence, vocabulary_item_id, result, response_time_ms, hint_used, answered_at from review_answers order by answered_at desc limit 100;" 2>&1 | tee "$evidence/30-review-answers.txt"
```

Duplicate answer check:

```bash
psql "$PSQL_DATABASE_URL" -c "select review_session_id, sequence, count(*) as count from review_answers group by review_session_id, sequence having count(*) > 1;" 2>&1 | tee "$evidence/31-duplicate-review-answers.txt"
```

Pass evidence:

- `31-duplicate-review-answers.txt` has zero rows.
- `response_time_ms` appears only on review answers.
- `daily_learning_states.reviewed_count` increments only for new answers.
- Stale or wrong-user callbacks do not create answers.

Save Telegram screenshots or redacted logs as:

- `40-review-callback-smoke.png` or `.txt`

## Weak Review Priority Evidence

Recent weak answers:

```bash
psql "$PSQL_DATABASE_URL" -c "select vocabulary_item_id, result, answered_at from review_answers where result in ('unsure', 'unknown') order by answered_at desc limit 50;" 2>&1 | tee "$evidence/32-weak-review-answers.txt"
```

Next plan candidates:

```bash
psql "$PSQL_DATABASE_URL" -c "select bi.batch_id, b.learning_date, bi.sequence, bi.vocabulary_item_id, bi.term_snapshot, bi.source from exposure_batch_items bi join exposure_batches b on b.id = bi.batch_id order by b.learning_date desc, bi.sequence limit 100;" 2>&1 | tee "$evidence/33-next-plan-items.txt"
```

Pass evidence:

- Recent `unknown` items appear before recent `unsure` items in next-day exposure candidates.
- Weak review items appear before ordinary new or long-unexposed words.

## Pilot Metrics Queries

Active days:

```bash
psql "$PSQL_DATABASE_URL" -c "select user_id, count(distinct learning_date) as active_days from exposure_batches where status = 'sent' group by user_id;" 2>&1 | tee "$evidence/34-active-days.txt"
```

Delivery reliability:

```bash
psql "$PSQL_DATABASE_URL" -c "select user_id, count(*) filter (where status = 'sent') as sent_batches, count(*) filter (where scheduled_for <= now()) as due_batches from exposure_batches group by user_id;" 2>&1 | tee "$evidence/35-delivery-reliability.txt"
```

Review start and completion:

```bash
psql "$PSQL_DATABASE_URL" -c "select rs.user_id, count(distinct rs.id) as review_sessions, count(rsi.id) as review_items, count(ra.id) as review_answers from review_sessions rs left join review_session_items rsi on rsi.review_session_id = rs.id left join review_answers ra on ra.review_session_id = rs.id group by rs.user_id;" 2>&1 | tee "$evidence/36-review-completion.txt"
```

Backlog trend:

```bash
psql "$PSQL_DATABASE_URL" -c "select user_id, learning_date, target_count, exposed_count, reviewed_count, carryover_count, backlog_count from daily_learning_states order by user_id, learning_date;" 2>&1 | tee "$evidence/37-backlog-trend.txt"
```

## Final Decision Inputs

Before submitting the evidence pack for M18/M20 review, run [M37 Evidence Pack Audit](./evidence-pack-audit.md).

Before the pilot:

- Runtime gate commands pass.
- M18 smoke evidence exists.
- M20 go criteria all pass.
- No-go criteria all false.

After the pilot:

- Stop conditions never triggered, or were handled and documented.
- Pilot completion criteria in M6 are measurable from saved evidence.
- M46 daily log and final metrics templates are filled.
- Final decision is recorded in the M20 decision record.
