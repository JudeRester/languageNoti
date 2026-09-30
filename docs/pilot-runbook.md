# M6 Pilot Runbook

원 작업 ID: M6

Status: current — 2026-08-27 through 2026-09-02 run closed `revise`; M6 product acceptance remains incomplete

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

## Closed 2026-08-27 Run

| Criterion | Result |
| --- | --- |
| Represented exposure dates | 7/7; pass |
| Delivery | 26/26 due batches; pass |
| Safety violations | 0; pass |
| Final backlog | 0/12; pass |
| Review start | 4/26 batches (15.4%, per-batch measure); historical 50% gate has an unresolved denominator (per-batch vs per-day) |
| Final qualitative feedback | collected; low pressure, prefers 3 pings/day, read-only disappearance and Review meaning exposure |
| Decision | revise; no new run authorized |

Technical continuity and low-pressure feedback passed. The two Telegram UX fixes are code-complete and automated-verified (2026-09-28: build clean, 186/186 tests); M6 remains incomplete because they still need user-visible acceptance on a real client and the historical Review-start target was neither formally retired nor met (and its denominator is unresolved). See [Pilot Run Closure — 2026-08-27](./pilot-run-closure-2026-08-27.md) and [M6 Remaining Work Context](./m6-remaining-work-context-2026-09-28.md).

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

These commands pass in the current Linux workspace. The 2026-08-19 restart reference is 176/176 tests, six applied migrations, preflight `ok: true`, and a static contract audit with zero failures and warnings. Re-run proportional checks after executable-code, environment, bot, or database changes.

Do not start a real pilot until these commands pass in the target runtime.

## Environment Verification

- `TELEGRAM_BOT_TOKEN` is present and points to the pilot bot.
- `DATABASE_URL` points to the intended pilot database.
- The approved pilot timezone is fixed to `Asia/Seoul`; timezone self-service is not implemented.
- Allowed window is valid and does not cross midnight in v0.1.
- `maxPingsPerDay` and `minPingIntervalMinutes` create at least one available send slot.
- No prior-local-date batch remains `scheduled` or `sending` before `/resume`.
- Planning follows the user's IANA timezone, excludes elapsed slots, and keeps only configured slots strictly later than the planning instant.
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
- Confirm prior-local-date scheduled batches cannot be claimed and receive an explicit preserved `skipped` disposition before pilot operation.
- Confirm failed batches keep `attemptCount` and `lastError` evidence.
- Confirm expired/completed review callbacks do not create duplicate answers.

## Pilot User Script

The original English add/remove/re-add and pause/resume script is completed qualification evidence from 2026-07-17. It is reference-only and must not be rerun as the current Day 0. The active profile now contains 12 manually confirmed German-to-Korean custom senses.

The 2026-07-23 and 2026-08-19 through 2026-08-25 runs are historical incomplete evidence. The separate 2026-08-27 through 2026-09-02 boundary completed all seven dates with the narrowly scoped M33 coordinator. That exception is now inactive and does not authorize another run.

The 2026-08-19 send itself passed due-count, sender-risk, idempotency, message-recording, exposure-row, allowed-window, and max-pings checks. The run failed continuity and engagement evidence, not single-send correctness.

Before a later pilot date, the user may confirm read-only state regardless of current notification eligibility:

```text
/language
/settings
/today
```

After the operator confirms the correct commit, bot, database, `Asia/Seoul` local date, at least one future configured slot, zero prior-date open batches, and sender risk 0, a currently paused user sends once:

```text
/resume
```

Skip `/resume` when the user is already active. If the start is abandoned, the user opts out, or any stop condition appears, send `/pause`. Do not add/remove seed content or change settings between planning and sending; settings changes affect future planning and do not rewrite already scheduled messages.

Daily:

- Plan whenever a future configured user-local slot remains. Elapsed slots are discarded without moving or compressing later slots; if none remain, record time exhaustion and create no batch.
- Read exposure messages.
- Optionally start the quick review from an exposure message.
- Use `/today` once at the end of the day.
- Use `/pause` and `/resume` if notifications feel too frequent.

Operator timing follows [User-Local Planning and Timezone Policy](./timezone-planning-policy.md), not a server-day boundary.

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

- `/start`, `/add`, `/remove`, `/list`, `/settings`, `/language`, `/today`, `/pause`, `/resume` screenshots or logs
- `M46-DAILY-PILOT-LOG.md` filled for each local date
- `M46-FINAL-METRICS.md` filled after the pilot
- `user_settings` snapshot after `/settings`
- vocabulary archive and re-add evidence
- Exposure message screenshot or log
- Review session screenshot or log
- Duplicate send test result
- due-batch count before every `send:once`; record all outcomes because the job can process up to 10 due batches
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

Use [M46 Pilot Daily Evidence](./pilot-daily-evidence.md) as the daily log template.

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
