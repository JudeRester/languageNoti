# M6 Pilot Runbook

Status: draft

## Goal

Verify that one user can use the Telegram SRS bot for seven days without the learning loop turning into pressure or notification noise.

This runbook is an early pilot guide. Before a real pilot starts, the M18 smoke checklist and M20 readiness gate must both pass.

## Expected Evidence

- M18 smoke checklist passes in a real runtime.
- M20 readiness gate has a go decision.
- Daily exposure delivery rate can be calculated.
- Exposure completion proxy can be calculated.
- Review start rate can be calculated.
- Review answer completion rate can be calculated.
- Carryover stability can be calculated.
- No duplicate send is observed.
- No allowed-window, max-pings/day, or duplicate-send violation is reported.
- User-facing copy avoids pressure words.

## Local Verification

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

These commands pass in the current Linux workspace. Run them again from the intended clean pilot commit before M20; the current reference result is 151/151 tests, two applied migrations, and preflight `ok: true`.

Do not start a real pilot until these commands pass in the target runtime.

## Environment Verification

- `TELEGRAM_BOT_TOKEN` is present and points to the pilot bot.
- `DATABASE_URL` points to the intended pilot database.
- Default timezone is `Asia/Seoul` unless the pilot user changes it.
- Allowed window is valid and does not cross midnight in v0.1.
- `maxPingsPerDay` and `minPingIntervalMinutes` create at least one available send slot.
- Missing or malformed required env vars fail startup before any send attempt.

## Database Rehearsal

Clean DB:

- Run migration.
- Create one pilot user and seed 20 to 40 vocabulary items.
- Run a Day 0 to Day 7 rehearsal.
- Confirm daily states and exposure/review events can be summarized.

Dirty DB:

- Restart with existing `scheduled`, `sent`, `failed`, and active/expired `review_sessions`.
- Confirm already sent batches are not sent again.
- Confirm failed batches keep `attemptCount` and `lastError` evidence.
- Confirm expired/completed review callbacks do not create duplicate answers.

## Pilot User Script

Day 0:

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

Run `/settings` changes before the first `plan:once`. Settings changes affect future planning and do not rewrite already scheduled messages.

Daily:

- Read exposure messages.
- Optionally start the quick review from an exposure message.
- Use `/today` once at the end of the day.
- Use `/pause` and `/resume` if notifications feel too frequent.

## Pilot User Guide

```text
This is a 7-day pilot for a Telegram word exposure bot.

The bot is not trying to test you or force review. It sends a small number of words during your allowed time window so you can read them casually.

Review is optional. You can ignore a message, read it only, or start a short review from the button.

Useful commands:
- /add word - meaning: add a word
- /remove word: remove a word from active planning
- /list: see active words
- /settings: see or change daily target, allowed window, and max pings
- /today: see today's learning state
- /pause: stop notifications
- /resume: start notifications again

Stored pilot data:
- Telegram user id and basic Telegram profile fields used by the bot
- Words and meanings you add
- Notification send logs
- Button taps and review answers
- Daily learning counts

You can pause at any time with /pause. After the pilot, you can ask the operator to export or delete your pilot data.
```

## Evidence Checklist

- `/start`, `/add`, `/remove`, `/list`, `/settings`, `/today`, `/pause`, `/resume` screenshots or logs
- `M46-DAILY-PILOT-LOG.md` filled for each local date
- `M46-FINAL-METRICS.md` filled after the pilot
- `user_settings` snapshot after `/settings`
- vocabulary archive and re-add evidence
- Exposure message screenshot or log
- Review session screenshot or log
- Duplicate send test result
- Duplicate callback test result
- 7 daily state snapshots
- Final metric summary
- Environment validation result
- Clean DB rehearsal result
- Dirty DB restart rehearsal result
- Failed/blocked/rate-limited send sample
- Pilot user guide sent to the user
- Data export/delete decision after pilot ends

## Evidence Capture Template

```text
Date:
Operator:
Commit:
Runtime:
Command:
Expected:
Actual:
Evidence file or screenshot:
DB rows inspected:
Redactions applied:
Decision:
Follow-up:
```

## Operational Log Fields

Use [M46 Pilot Daily Evidence](./m46-pilot-daily-evidence.md) as the daily log template.

- `user_id`, `learning_date`, timezone
- planned/sent/skipped/failed batch count
- send result: success, failed, blocked, rate_limited
- skip reason: outside window, max pings exceeded, min interval, paused, already sent
- idempotency key and batch status transition
- Telegram `message_id`
- review started/completed/abandoned/expired count
- known/unsure/unknown count
- carryover count, backlog count, next-day selected count
- `/pause`, `/resume`, settings change events
- message template name or version

## Failure Recovery Checks

- DB connection failure: stop sending, keep process unhealthy, retry only after connection is restored.
- Telegram blocked/rate limited: record send failure and do not loop-send the same batch.
- Bot restart: claim only `scheduled` due batches and never resend `sent` batches.
- Duplicate send suspicion: check idempotency key, batch status transition, and Telegram `message_id`.
- Pause day: send count must be 0; resume must not create sudden notification pressure.

## Stop Conditions

Stop the pilot and pause the pilot user if any item happens:

- Any send occurs outside the allowed window.
- Any duplicate Telegram message is sent for the same batch.
- More than `maxPingsPerDay` sends occur on one local date.
- Review is recorded without explicit user action.
- Review is recorded for the wrong Telegram user.
- The user says the bot feels pressuring or annoying.
- `/today` cannot be reconciled with DB rows.
- Backlog exceeds twice the daily target for two consecutive active days.

## Pressure Words To Avoid

- failure
- overdue
- unfinished
- missed goal
- required review
- must complete
- backlog
- carryover

Prefer:

- shown again
- saved for later
- today's words
- quick check
- pause anytime

## Pilot Completion Criteria

- The user receives exposure messages on at least 4 of 7 days.
- There are 0 sends outside the allowed window.
- There are 0 duplicate Telegram messages for the same batch.
- There are 0 max pings/day violations.
- Review is only recorded after explicit user action.
- Carryover/backlog does not grow for three consecutive active days.
- Final backlog is no more than initial backlog plus one daily target.
- Maximum backlog is no more than twice the daily target.
