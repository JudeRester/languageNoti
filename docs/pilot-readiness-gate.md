# M20 Pilot Readiness Gate

원 작업 ID: M20

Status: current — 2026-08-27 through 2026-09-02 run closed `revise`; no new pilot authorized

Latest decision: post-pilot `revise` on 2026-09-03 UTC. The fixed one-user M33 coordinator passed technical continuity, but product acceptance remains incomplete. This does not approve another run, public operation, or a general multi-timezone scheduler.

## Goal

The completed boundary achieved 7/7 active dates and 26/26 batch delivery with zero recorded safety violations. It produced 66/84 opened items, four Review starts across 26 sent batches, and 12/12 Review answers. Final feedback reported an acceptable experience and pressure 1/5, preferred three pings/day, and identified the read-only card-disappearance and Review meaning-leak defects. The run remains `revise` because both UX issues and the Review-start criterion remain unresolved.


Decide whether the current MVP is ready for a 1-user, 7-day Telegram pilot, and define exactly what evidence must be collected before, during, and after the pilot.

This gate does not replace the M18 smoke checklist. It sits after M18:

```text
M18 smoke checklist passes -> M20 readiness gate passes -> 1-user pilot starts
```

## Scope

Pilot size:

- 1 Telegram user
- 7 calendar days
- Asia/Seoul as the default timezone
- Real Telegram sandbox bot
- Real PostgreSQL database

Pilot objective:

- Confirm that exposure notifications create a sustainable learning trigger.
- Confirm that optional review does not feel forced.
- Confirm that daily state counters explain what happened.
- Confirm that duplicate send and duplicate callback risks are controlled.

Out of scope:

- AI examples or distractor generation
- Advanced SRS scheduling
- Multi-user operations
- Payment, social features, leaderboard, or dashboard
- General multi-user or open-ended recurring cron/systemd/worker operation. M33 was accepted only for the completed fixed-date, one-user coordinator and does not authorize reuse.

For the recurring scheduler decision, use [M33 Scheduler Readiness Decision](./scheduler-readiness-decision.md).

## Required Preflight

Runtime:

- Node.js and npm are available.
- PostgreSQL is available.
- Telegram sandbox bot token is available.
- `.env` points to the sandbox bot and pilot database.

For a local PostgreSQL setup path, use [M23 Local Runtime Bootstrap](./m23-local-runtime-bootstrap.md).

Operator:

- One operator is responsible for starting and stopping the bot.
- The operator knows the exact `.env` file being used.
- The operator has DB read access before the first send.
- The operator has a safe place to store redacted evidence.
- The operator can stop the process and pause the pilot user within 10 minutes.

Commands:

```bash
npm install
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate:deploy
npm run preflight
npm run build
npm test
```

M18 smoke:

- `/start`, `/add`, `/remove`, `/list`, `/settings`, `/language`, `/today`, `/pause`, and `/resume` pass.
- `/language switch <target> <explanation>` applies on the next user-local date and English fallback remains off unless explicitly enabled.
- Removed vocabulary is archived, hidden from `/list`, and can be re-added.
- `/settings` updates N/day, allowed window, and max pings/day.
- `/settings` is exercised before `plan:once` so the next planning run uses the updated values.
- `plan:once` creates expected batches.
- `send:once` sends expected Telegram messages.
- Exposure read callback records opened state.
- Exposure review CTA starts a review session.
- Review answers record response time only inside review.
- `38-exposure-once.txt` proves the exposure-once path ran before callback smoke review.
- Callback smoke evidence files `39-exposure-callback-smoke.*` and `40-review-callback-smoke.*` show read/opened, review CTA, answer, duplicate/stale, and wrong-user behavior against the intended bot, user, and database.
- The `exposure-callback` audit profile has no required failures.
- Weak answers affect the next planning priority.
- `/today` shows target, exposed, reviewed, carryover, and backlog counts.

## Go Criteria

Start the pilot only if all items are true:

- Build, tests, Prisma generation, and migration pass in the target runtime.
- Runtime preflight reports `ok: true` in the target database.
- M18 smoke checklist has dated evidence.
- Pilot user can pause and resume notifications.
- Pilot user has received a short data notice before the first real send.
- Any corpus-backed content shown to the user has a user-display-approved release and reviewed gloss/example; otherwise the pilot uses manually confirmed custom senses only.
- Operator can inspect DB rows for user, settings, vocabulary, batches, events, reviews, and daily state.
- Operator can stop all sends within 10 minutes.
- There is a written rollback or stop procedure.
- M44 operator stop drill is filled or dry-reviewed with dated evidence.
- No known duplicate-send path is untested.
- No known callback ownership path is untested.
- M42 has reviewed callback smoke files `39` and `40`, and the files reconcile with DB callback/review rows.
- M42 has reviewed `38-exposure-once.txt` and the `exposure-callback` audit result.

## No-Go Criteria

Do not start the pilot if any item is true:

- `npm run build` or `npm test` cannot run in the target runtime.
- Prisma migration cannot be applied to a clean pilot database.
- Telegram send succeeds but DB status is not updated.
- `send:once` can send the same batch twice.
- Duplicate answer taps can create duplicate answers or double-increment reviewed count.
- Callback smoke evidence files `39` and `40` are missing, stale, or cannot be tied to the intended bot, user, database, and commit.
- `38-exposure-once.txt` or the `exposure-callback` audit result is missing.
- Exposure read/opened, review CTA, review answer, duplicate/stale, or wrong-user callback behavior is untested.
- `/pause` does not prevent later sends.
- `/today` cannot be reconciled with DB state.
- The pilot user has not seen the data notice.

## Stop Conditions

Stop the pilot immediately and pause the user if any item happens:

- Any notification is sent outside the allowed window.
- More than `maxPingsPerDay` notifications are sent in one local day.
- The same exposure batch is delivered more than once.
- A review answer is recorded for the wrong Telegram user.
- The bot sends while the user is paused.
- The pilot user reports pressure, annoyance, or unclear consent.
- Backlog exceeds twice the daily target for two consecutive active days.
- The operator cannot explain `/today` numbers from DB rows.
- Telegram returns blocked/rate-limited errors repeatedly and the bot keeps retrying without operator control.

## Daily Operator Routine

Before first send:

- Confirm the user's local date and allowed window.
- Confirm active vocabulary count.
- Run `npm run plan:once` while at least one configured user-local slot remains in the future; inspect excluded/remaining slot counts and record time exhaustion if none remain.
- Inspect planned batches and daily state.
- Run `./scripts/check-sender-state.sh`.
- Confirm the currently due batch count exactly matches the notifications intended for this invocation. `send:once` can process up to 10 due batches.
- Run `npm run send:once`.
- Confirm Telegram message count.

After user interaction:

- Check `exposure_events.opened_at`.
- Check `review_sessions` status.
- Check `review_answers` count and response times.
- Check `daily_learning_states.exposed_count` and `reviewed_count`.
- Check failed batches and Telegram error samples.
- Fill `SENDER-RECOVERY-NOTE.md` if any stale, failed, blocked, rate-limited, network, unknown, or duplicate-send risk appears.

End of day:

- Capture `/today`.
- Record planned, sent, opened, reviewed, carryover, and backlog counts.
- Fill the matching day section in `M46-DAILY-PILOT-LOG.md`.
- Record user qualitative feedback in one or two sentences.
- Decide whether to continue, pause, lower target, or stop.

## Reusable Launch And Stop Procedure

The following is a reusable template, not authorization for a new run.

Manual pilot launch:

1. Record the commit hash.
2. Load the pilot `.env`.
3. Run the preflight commands.
4. Start the bot process with the project dev/start command.
5. Confirm `/start`, `/settings`, `/remove`, `/language`, `/today`, `/pause`, and `/resume` work from the sandbox Telegram user or are covered by the accepted M42 Yellow evidence boundary.
6. Confirm no prior-local-date batch remains `scheduled` or `sending`.
7. Run `npm run plan:once` at an operator-selected time with at least one configured future user-local slot.
8. Inspect planned and due batch counts before sending.
9. Run `./scripts/check-sender-state.sh`.
10. Run `npm run send:once` only when the due count matches the intended sends.
11. Confirm every Telegram delivery and DB status returned by the bounded run.

Manual daily operation:

- Use one explicit plan; the planner discards slots at or before its captured instant and never compresses them. Invoke `send:once` separately at each remaining intended due slot after inspecting the due count.
- Do not enable recurring cron for the pilot unless M33 is accepted with dated evidence.
- Keep command output and DB evidence for each send day.

Safe stop:

1. Send `/pause` for the pilot user.
2. Confirm user status is paused in DB.
3. Stop the bot process.
4. Do not run `send:once` again until a new go decision is written.
5. Preserve evidence before attempting cleanup.

## Evidence Pack

Create one folder or note for the pilot with:

- Date and timezone.
- Commit hash used for the pilot.
- Runtime versions for Node.js, npm, PostgreSQL.
- `.env` keys present, with secrets redacted.
- Build/test/migration command output.
- M18 smoke checklist result.
- Daily DB snapshots or query output for `daily_learning_states`.
- Exposure batch IDs and Telegram message IDs.
- Review session IDs and answer counts.
- Duplicate-send check result.
- Duplicate-callback check result.
- `38-exposure-once.txt` from the intended runtime.
- `39-exposure-callback-smoke.*` showing exposure read/opened callback behavior.
- `40-review-callback-smoke.*` showing review CTA, answer, duplicate/stale, and wrong-user callback behavior.
- `exposure-callback` audit output with no required failures.
- Pause/resume check result.
- Stop-condition audit for each day.
- Pilot user's final feedback.
- Final go-forward decision: continue, revise, or stop.
- `M46-DAILY-PILOT-LOG.md` and `M46-FINAL-METRICS.md` after the pilot.

Before using the folder for go/no-go review, run [M37 Evidence Pack Audit](./evidence-pack-audit.md) to catch missing command output and obvious evidence gaps.

After M37 passes, apply [M42 Pre-M20 Operator Decision Matrix](./operator-decision-matrix.md) to classify remaining human-review risk before finalizing `M20-DECISION.md`.

## Minimum Metrics

Compute these after 7 days:

- Active days: count of local dates with at least one sent exposure.
- Delivery reliability: sent batches divided by planned due batches.
- Opened proxy: sent batches with opened events divided by sent batches.
- Review start rate: review sessions divided by sent exposure batches. (Denominator note: this is the **per-batch** definition, and it produced the reported 4/26 = 15.4%. The Event Tracking Spec and `src/pilot/simulation.ts` instead compute a **per-day** rate. The two are not the same measure; the canonical denominator is unresolved — see [M6 Remaining Work Context](./m6-remaining-work-context-2026-09-28.md) item 4.)
- Review answer completion: review answers divided by review session items.
- Duplicate send count: same exposure batch with more than one Telegram message id.
- Duplicate answer count: more than one answer row for the same session and sequence.
- Allowed-window violations: sent timestamps outside the user's configured window.
- Max-pings violations: sent batches per local date greater than `maxPingsPerDay`.
- Final backlog ratio: final backlog count divided by daily target.
- Backlog increase days: count of days where backlog is greater than the previous active day.

Metric sources:

- `exposure_batches` for planned, sent, status, learning date, and Telegram message id.
- `exposure_events` for opened state and item exposure.
- `review_sessions` and `review_answers` for review start and answer completion.
- `daily_learning_states` for target, exposed, reviewed, carryover, and backlog.
- Telegram screenshots or logs for user-visible delivery evidence.

## Data Notice

Send this before the pilot starts:

```text
This pilot stores your Telegram user id, words you add, notification send logs, button taps, review answers, and daily learning counts.

The goal is to check whether lightweight word exposure works without pressure. Review is optional. You can pause with /pause at any time.

After the 7-day pilot, we can delete or export your pilot data on request.
```

## Data Retention

Pilot data:

- Keep raw pilot DB data only as long as needed for analysis.
- Default retention after pilot end: 30 days.
- Redact Telegram token, chat ids in screenshots when possible, and any unrelated Telegram content.
- Store evidence in a local pilot folder or Obsidian note with the commit hash and date.
- Do not share raw screenshots or DB exports outside the project without the pilot user's approval.

Deletion request:

1. Export aggregate metrics if the user agrees.
2. Delete or anonymize the pilot user's rows from user, vocabulary, exposure, review, and daily state tables.
3. Confirm no future scheduled batches remain for that user.
4. Record the deletion date and operator.

## Rollback

Soft stop:

1. Send `/pause` for the pilot user.
2. Confirm user status is paused in DB.
3. Do not run `send:once`.
4. Keep DB records for diagnosis.

Hard stop:

1. Stop the bot process.
2. Revoke or rotate the Telegram sandbox token if accidental sends continue.
3. Snapshot the pilot DB for diagnosis.
4. Record the stop condition and affected batch/message IDs.

Data cleanup:

1. Export pilot evidence if the user agrees.
2. Delete pilot user data if requested.
3. Confirm no future scheduled batches remain for the pilot user.

## Decision Record

The evidence initializer creates `M20-DECISION.md`, `DATA-NOTICE.md`, `M42-OPERATOR-MATRIX.md`, `STOP-DRILL.md`, and `SENDER-RECOVERY-NOTE.md` templates. Fill the recovery note only if sender risk appears.

Before filling the final decision, apply [M42 Pre-M20 Operator Decision Matrix](./operator-decision-matrix.md).

Before pilot:

- Gate owner:
- Date:
- Commit:
- Decision: go / no-go
- Reason:

After pilot:

- Date: 2026-09-03 UTC
- Decision: revise
- Reason: seven-day delivery and safety passed; final feedback was low-pressure but found read-only disappearance and Review meaning exposure, and Review start was 4/26 batches (15.4%).
- Top product learning: pressure was low and three pings/day is preferred, but read-only must preserve its card and Review must replace its source card; voluntary Review initiation remained low.
- Top technical risk: Linger=no remains unresolved for future unattended host operation; run-local stop-drill and M42 records also remain incomplete.
- M6 impact: runtime completion passed; product acceptance remains incomplete.
- Closure: [Pilot Run Closure — 2026-08-27](./pilot-run-closure-2026-08-27.md)
