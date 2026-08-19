# Verification Gates

Status: active — Linux/Bash

## Current Decision

Gate H readiness passes for the fixed-`Asia/Seoul`, one-user, manually monitored pilot. M42 is Yellow and M20 records owner-approved GO. M6 remains in progress until seven user-local dates and final M46 metrics are reviewed.

Last verified locally on 2026-07-23 using clean runtime commit `237a75c`:

- Gate A Runtime Foundation: **pass**
- Gate B User Command Loop: **pass**
- Gate C Planning: **pass**
- Gate D Sending: **pass**
- Gate E Exposure Callbacks: **pass**
- Gate F Review: **pass**
- Gate G Carryover/Weak Priority: **pass**
- Gate H Pilot Readiness: **pass for scoped pilot**
- Docker is optional and is not part of the pass/fail decision

## Completion Rule

The MVP can enter a 1-user pilot only when:

- Gates A-G have evidence for the same clean commit and intended database.
- M18 smoke is complete.
- M21 DB snapshots and duplicate checks are complete.
- M42 has no unresolved red/no-go item.
- M20 explicitly records go.
- the pilot user received the data notice.
- the operator can stop sends and pause the user.

## Gate Matrix

| Gate | Scope | Current status | Primary evidence |
| --- | --- | --- | --- |
| A | Runtime foundation | **pass** | runtime capture and `runtime-base` audit |
| B | User command loop | **pass** | Telegram command smoke and user/settings/vocabulary rows |
| C | Planning | **pass** | `plan:once`, batch/item/daily-state rows |
| D | Sending | **pass** | `send:once`, Telegram message, sender DB rows |
| E | Exposure callbacks | **pass** | read-only and Review CTA paths, repeat/stale/wrong-user guards |
| F | Review | **pass** | hint, three-answer completion, exit, stale/wrong-user guards |
| G | Carryover/weak priority | **pass** | weak-signal priority, repeat-plan idempotency, daily-state reconciliation |
| H | Pilot readiness | **pass** | same-commit send/callback pack, M42 Yellow, M20 GO, consent and stop control |

## Gate A — Runtime Foundation

Required:

- clean Git commit recorded in the evidence pack
- `npm ci`, Prisma validate/generate/migrate, preflight, build, and tests exit 0
- preflight reports `ok: true` and zero unresolved migrations
- runtime manifest matches the evidence folder and commit
- secrets are redacted

Current evidence: passed at `22f7db9` with build success, 151/151 tests, two applied migrations, preflight `ok: true`, sender risk 0, and `runtime-base` audit success.

## Gate B — User Command Loop

Required Telegram sandbox coverage:

- `/start`, `/help`, `/add`, duplicate add, `/remove`, re-add, `/list`
- `/settings` read/update
- `/today`, `/pause`, and `/resume`

Required DB coverage: `users`, `user_settings`, and `vocabulary_items`.

Pass when commands are idempotent, archived vocabulary is handled correctly, and pause/resume changes persisted status.

Current evidence: passed on commit `236f416` with the full command set, a confirmed user-visible `/today` response, and matching user/settings/vocabulary snapshots.

## Gate C — Planning

Required:

- `npm run plan:once` output
- `exposure_batches`, `exposure_batch_items`, and `daily_learning_states` snapshots
- duplicate idempotency-key query

Pass when timezone, allowed window, target, batch size, max pings, and repeated-run idempotency are correct.

Current evidence: passed on commit `5a8433a` with one future 22:30 batch, three ordered items, a target-12 daily state, zero duplicate idempotency keys, and a repeated plan that created zero new batches.

## Gate D — Sending

Required:

- pre-send sender-state report
- `npm run send:once` output
- Telegram sandbox message evidence
- sent batch/event/vocabulary/daily-state snapshots
- duplicate Telegram message ID query

Pass when one due batch is sent at most once, pause is respected, success/failure is recorded, and no unrecorded outcome occurs.

Current evidence: passed on commit `ee8e4f8` with Telegram message ID 44, one sent batch, three events, exposed count 3, a zero-send repeated run, zero duplicate IDs/events, and user-visible confirmation.

## Gate E — Exposure Callbacks

Required:

- read-only CTA and Review CTA screenshots/logs
- opened exposure-event rows
- stale, repeated, and wrong-user handling evidence

Pass when opening is idempotent, Review starts only after open recording, and repeated CTA use does not duplicate a source Review session.

Current evidence: passed on the `1dd1cb7` runtime baseline. Review CTA marked all three events opened and created one source Review session; repeated use did not duplicate it. A separate read-only CTA opened all three events and created zero Review sessions. Repeated, stale, missing-batch, and wrong-user checks left DB counts unchanged.

## Gate F — Review

Required:

- hint, answer, next-question, completion, exit, and stale callback evidence
- `review_sessions`, `review_session_items`, and `review_answers` snapshots
- duplicate-answer query

Pass when answers are unique per sequence, transitions are atomic, response time is Review-only, and wrong-user/stale callbacks are safe.

Current evidence: passed on the `1dd1cb7` runtime baseline. One session exercised the explicit exit path; a second completed all three items with `known`, `known`, and `unsure`, with hints and Review-only response times recorded for every sequence. Duplicate/stale and wrong-user checks produced safe responses and no extra answers or counters.

## Gate G — Carryover And Weak Priority

Required:

- daily-state carryover/backlog snapshots
- weak-answer query
- next-plan ordering evidence
- `/today` reconciliation

Pass when weak items rank correctly, duplicate weak signals collapse, and carryover/backlog remains bounded.

Current evidence: passed with a controlled next-local-day plan. The single `unsure` word `subtle` ranked first, duplicate weak signals collapsed to one latest signal, the repeated planner run created zero new batches, and `/today` reconciled to target 12 with zero exposed/reviewed/carryover/backlog for the planned day.

## Gate H — Pilot Readiness

Required:

- completed M18 checklist
- M21 evidence pack
- completed M42 matrix
- M20 go decision
- sent data notice
- reviewed stop drill
- M45 recovery note when sender risk was observed

Pass when all M20 go criteria are true and every no-go condition is false.

Current evidence: the pilot data notice, M18 reconciliation, M21 DB snapshots, current-manifest plan/send/exposure steps, real Telegram positive callbacks, same-commit live-DB negative callbacks, duplicate/window checks, pause guard, and timed stop evidence pass. Pre-M42 and pre-M20 audits have zero required failures. M42 classified the remaining current-run command and dry-stop limitations as Yellow; the owner accepted them and recorded M20 GO on 2026-07-23. That run stopped after one represented date and is incomplete. A separately bounded restart was authorized and freshly verified on 2026-08-19; recurring scheduling remains disabled.

This pass does not cover public, multi-user, multi-timezone, or recurring-scheduler readiness. See [User-Local Planning and Timezone Policy](../../docs/timezone-planning-policy.md).

## Stop Conditions

Immediately stop sends and pause the pilot user when:

- a send occurs outside the allowed window or above max pings
- a batch is delivered more than once
- a send occurs for a paused/blocked user
- a callback writes data for the wrong Telegram user
- duplicate answer taps double-record or double-count
- sender reports `sent_unrecorded` or `failed_unrecorded`
- `/today` cannot be reconciled with DB state
- backlog exceeds twice the target for two consecutive active days
- the pilot user reports pressure, unclear consent, or annoyance

## Evidence Commands

```bash
./scripts/runtime-evidence-precheck.sh
./scripts/capture-runtime-evidence.sh --evidence-path "$evidence" --redact
./scripts/check-sender-state.sh --env .env --fail-on-risk
./scripts/audit-evidence-pack.sh --evidence-path "$evidence" --profile runtime-base
./scripts/audit-evidence-pack.sh --evidence-path "$evidence" --profile pre-m42
./scripts/audit-evidence-pack.sh --evidence-path "$evidence" --profile pre-m20
```

Use [Next Runtime Steps](../../NEXT-RUNTIME-STEPS.md) for sequencing and [M21 Runtime Evidence Queries](../../docs/m21-runtime-evidence-queries.md) for DB snapshots.
