# M52 Exposure Once Unrecorded Exit

Status: draft

## Purpose

Keep `exposure:once` aligned with the M51 sender safety behavior.

M51 made `send:once` exit nonzero when the sender reports an unrecorded outcome. `exposure:once` also runs the sender after planning, so it must follow the same rule.

## Behavior

Both commands now fail the process when `unrecordedCount` is greater than 0:

- `npm run send:once`
- `npm run exposure:once`

M37 audit with `--require-exposure-once` also fails if `38-exposure-once.txt` contains `sent_unrecorded`, `failed_unrecorded`, or a positive `unrecordedCount`.

The shared helper is:

- `src/jobs/sender-run-exit.ts`

## Operator Meaning

If either command exits nonzero because of an unrecorded sender outcome:

- stop sending
- preserve the command output
- remember that `exposure:once` may have already created planning rows before the sender stopped
- inspect Telegram and DB evidence
- fill `SENDER-RECOVERY-NOTE.md`
- use M33/M44/M45 before any manual retry, reschedule, or DB correction

## Boundary

M52 does not add automatic retry or stale-lock recovery.

It only makes the combined plan-and-send command respect the same stop semantics as `send:once`.
