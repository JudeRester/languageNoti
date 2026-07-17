# Verification Gates

Status: active — Linux/Bash

## Current Decision

M6 Pilot Readiness is no-go.

Last verified locally on 2026-07-17 at commit `236f416`:

- Gate A Runtime Foundation: **pass**
- Gate B User Command Loop: **pass**
- Gate C Planning: **pass**
- Gate D Sending: **pass**
- Gates E-F: **in progress**
- Gate G: implementation and automated tests exist; real runtime evidence is pending
- Gate H Pilot Readiness: **blocked**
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
| E | Exposure callbacks | in progress | Review CTA/repeat guard passed; read-only path pending |
| F | Review | in progress | answer/advance/exit passed; hint/full completion/stale pending |
| G | Carryover/weak priority | pending | next-plan and daily-state reconciliation |
| H | Pilot readiness | blocked | M18, M21, M42, M20, stop drill, data notice |

## Gate A — Runtime Foundation

Required:

- clean Git commit recorded in the evidence pack
- `npm ci`, Prisma validate/generate/migrate, preflight, build, and tests exit 0
- preflight reports `ok: true` and zero unresolved migrations
- runtime manifest matches the evidence folder and commit
- secrets are redacted

Current evidence: passed with build success, 151/151 tests, one applied migration, and `runtime-base` audit success.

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

Current evidence: Review CTA marked all three events opened, created one source Review session, and repeated use created no duplicate session. The read-only CTA runtime path remains.

## Gate F — Review

Required:

- hint, answer, next-question, completion, exit, and stale callback evidence
- `review_sessions`, `review_session_items`, and `review_answers` snapshots
- duplicate-answer query

Pass when answers are unique per sequence, transitions are atomic, response time is Review-only, and wrong-user/stale callbacks are safe.

Current evidence: one three-item session recorded a known answer with response time, advanced to sequence 2, and was abandoned by user choice. Hint, full three-answer completion, and Review stale runtime paths remain.

## Gate G — Carryover And Weak Priority

Required:

- daily-state carryover/backlog snapshots
- weak-answer query
- next-plan ordering evidence
- `/today` reconciliation

Pass when weak items rank correctly, duplicate weak signals collapse, and carryover/backlog remains bounded.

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
