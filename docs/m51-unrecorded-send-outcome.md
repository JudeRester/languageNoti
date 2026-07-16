# M51 Unrecorded Send Outcome

Status: draft

## Purpose

Expose a dangerous sender state instead of hiding it as `no_due_batch`.

If Telegram accepts a message but the database write that marks the batch as sent fails, the operator must treat that as a stop condition. The message may already be visible to the user, but the DB does not yet prove delivery.

## Outcomes

`send:once` JSON can now include:

- `sent_unrecorded`: Telegram send succeeded, but `markBatchSent` returned false.
- `failed_unrecorded`: Telegram send failed, but `markBatchFailed` returned false. The original Telegram failure stays in `reason` and `error`; the DB recording failure is described in `recordError`.

The sender runner counts these as `unrecordedCount` and stops draining more batches. `send:once` and `exposure:once` exit nonzero when `unrecordedCount` is greater than 0.

M37 audit with `--require-send` also fails if `13-send-once.txt` contains `sent_unrecorded`, `failed_unrecorded`, or a positive `unrecordedCount`.

M52 later added the same audit behavior for `--require-exposure-once` and `38-exposure-once.txt`.

`capture-runtime-evidence.sh` preserves the captured command output for nonzero exits so the unrecorded sender JSON remains available for review.

## Operator Meaning

If `unrecordedCount` is greater than 0:

- stop sending
- preserve Telegram evidence
- inspect `exposure_batches` and `exposure_events`
- fill `SENDER-RECOVERY-NOTE.md`
- do not reschedule or retry until M33/M45 recovery review is complete

## Boundary

M51 does not implement automatic stale-lock recovery or automatic retry.

It only makes the risk visible in the sender outcome so the existing operator stop/recovery flow can catch it.
