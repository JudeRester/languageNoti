# M33 Scheduler Readiness Decision

원 작업 ID: M33

Status: historical acceptance completed for the 2026-08-27 one-user `Asia/Seoul` coordinator; broader recurring scheduling remains no-go

## Goal

Define when the MVP may move from manual `plan:once` / `send:once` operation to a recurring scheduler, and document the send failure boundaries that must be closed first.

This decision exists because the scheduler is only a trigger. The correctness boundary is:

```text
claim due batch -> send Telegram message -> record sent/failed state -> produce evidence
```

## Closed Decision

The repository systemd user timer was enabled only for the explicitly authorized 2026-08-27 through 2026-09-02 one-user pilot. It completed that boundary and is now disabled/inactive. Its five-minute contract rejected overlap, audited sender risk before and after work, planned idempotently, and sent at most one due batch per run.

Do not reactivate this timer or run `plan:once`, `send:once`, or `exposure:once` without a new dated decision. The safe current checks are read-only:

```bash
systemctl --user is-enabled language-noti-pilot.timer
systemctl --user is-active language-noti-pilot.timer
./scripts/check-sender-state.sh --env .env --fail-on-risk
```

The exact historical contract and stop procedure are in [One-User Pilot Coordinator](./pilot-coordinator.md). Public, multi-user, arbitrary-timezone, and self-service timezone scheduling remain no-go.

## Current Implementation Boundary

The sender currently supports:

- Claiming one due `scheduled` batch with an atomic database update.
- Moving the claimed batch to `sending`.
- Recording `locked_at`, `lock_owner`, and incrementing `attempt_count`.
- Sending one Telegram message for the claimed batch.
- Marking the batch `sent` only when `id + status=sending + lock_owner` still match.
- Recording exposure events and vocabulary exposure counts after a successful send.
- Marking the batch `failed` only when `id + status=sending + lock_owner` still match.
- Storing failure reason and optional `retry_after` metadata in `last_error`.
- Skipping paused or blocked users during due batch claim.
- Revalidating the batch learning date against the user's current local date at claim time.
- Revalidating the user's current local time against current allowed-window settings at claim time.
- Recomputing the current local-date sent count against the current max-pings/day setting at claim time.

The sender currently does not support:

- Automatically retrying `failed` batches.
- Scheduling a future retry from Telegram `retry_after`.
- Recovering stale `sending` locks after process crash.
- Reconciling the case where Telegram send succeeded but the process died before `markBatchSent`.
- Running a recurring loop with operator rate controls.
- Independently expiring a same-local-date batch that becomes late after planning; manual operation still inspects due counts before sending.
- Expiring prior-date scheduled rows automatically; they remain unclaimable and require an operator disposition.

## Recurring Scheduler Go Criteria

Recurring scheduling can be considered only after all items are true:

- M18 smoke checklist has passed in a real runtime.
- M20 pilot readiness has a dated go decision.
- `send:once` has evidence that re-running it does not resend already sent batches.
- A stale `sending` lock policy is implemented or an explicit manual recovery procedure is accepted.
- Telegram blocked, rate-limited, and network timeout paths have evidence from tests or sandbox-safe mocks.
- The operator can pause all sends within 10 minutes.
- There is a written max loop frequency and max batches per run.
- There is evidence that allowed-window is revalidated at send time and max-pings/day is enforced by planning.
- The trigger selects planning eligibility per user-local date and never assumes one server or country day boundary.
- Future-slot filtering is implemented; DST overlap/gap, timezone changes, late-send expiry, and downtime recovery still require explicit policies and tests.
- There is a stop procedure for repeated failures.

## Required Recurring Trigger Contract

Before any recurring trigger is enabled, write the exact contract for:

- Trigger type: node-cron, VPS cron, GitHub Actions, hosted scheduler, or worker loop.
- Loop frequency.
- Timezone used by the trigger.
- Whether the trigger runs `plan`, `send`, or `plan -> send`.
- Maximum batches per send run.
- Overlap prevention if a previous run is still active.
- `lock_owner` naming convention.
- Catch-up behavior after downtime.
- Stop switch and operator command sequence.
- Evidence location for every automatic run.

The one-user implementation of this contract is [One-User Pilot Coordinator](./pilot-coordinator.md). Any materially different trigger remains no-go.

## No-Go Criteria

Do not enable recurring scheduling if any item is true:

- Runtime build, tests, migration, or preflight are missing.
- Telegram sandbox smoke has not been captured.
- Any batch can be sent twice by repeated `send:once`.
- Any `sending` batch can remain indefinitely without an operator-visible recovery path.
- Failed batches are retried automatically without a cap.
- Rate-limited sends can loop faster than Telegram's `retry_after`.
- The operator cannot inspect `exposure_batches.status`, `attempt_count`, `last_error`, `locked_at`, and `lock_owner`.
- The pilot user cannot pause sends.

## Stale Sending Lock Policy

Current policy for v0.1 pilot:

- Treat stale `sending` batches as a stop condition, not as an automatic retry target.
- If stale `sending` appears during pilot verification, run [M44 Operator Stop Drill](./operator-stop-drill.md) before deciding on any manual recovery.
- Do not reset a `sending` batch to `scheduled` without operator review.
- Before any manual recovery, inspect Telegram evidence for the batch's `telegram_message_id`, user-visible message, and DB `sent_at`.
- If Telegram delivery is confirmed but DB is still `sending`, prefer a manual DB correction with evidence rather than resending.
- If Telegram delivery is not confirmed, write [M45 Sender Recovery Note](./sender-recovery-note.md) before deciding whether to mark `failed` or reschedule.

Future implementation may add:

- `next_attempt_at`
- `max_attempts`
- `failure_reason`
- `last_failure_at`
- an operator command or job to list stale locks
- a recovery command that requires an explicit batch id

## Failure Handling Policy

For the current MVP:

- `blocked`: mark failed, stop sending to that user until operator review.
- `rate_limited`: mark failed with `retry_after` metadata; do not automatic-loop retry in v0.1.
- `network`: mark failed; operator decides whether to reschedule after checking Telegram visibility.
- `unknown`: mark failed and require operator review.

Automatic retries are deferred because accidental duplicate Telegram messages are worse for the MVP pilot than a missed exposure.

## Manual Pilot Procedure

Daily pilot sending is user-local, not server-day based:

1. Confirm the pilot user's IANA timezone and local date.
2. Run `npm run plan:once` while a configured slot remains strictly later than the captured instant. Elapsed slots are discarded without movement; if none remain, record time exhaustion and create no batch.
3. Inspect planned local/UTC times and policy snapshots.
4. Confirm the due count matches the intended sends. The current `send:once` job can drain up to 10 due batches.
5. Run `npm run send:once` only at an intended due slot.
6. Inspect sent, failed, skipped, and still-scheduled batches.
7. Record duplicate-send and local-window checks.
8. Stop if any batch is stuck in `sending`, repeatedly `failed`, or inconsistent with Telegram evidence.

See [User-Local Planning and Timezone Policy](./timezone-planning-policy.md).

## Evidence Queries

Use the M21 evidence pack and include this focused query before any recurring scheduler decision:

```sql
select
  id,
  user_id,
  learning_date,
  scheduled_for,
  status,
  sent_at,
  telegram_message_id,
  attempt_count,
  locked_at,
  lock_owner,
  last_error
from exposure_batches
order by scheduled_for desc, created_at desc
limit 50;
```

Decision evidence must include:

- Runtime command output.
- Telegram sandbox screenshots or redacted logs.
- The focused `exposure_batches` query.
- M34 sender state diagnostic output.
- M34 requires host `psql`; an optional Compose database is accessed through its published `DATABASE_URL`.
- Duplicate-send query output.
- Concurrent claim or repeated-run evidence showing duplicate count zero.
- Stale `sending` lock simulation or accepted manual recovery evidence.
- Sender recovery note if any stale, failed, rate-limited, or unknown send state was observed.
- Rate-limit mock or sandbox-safe evidence.
- Operator decision: keep manual / enable recurring / stop.
