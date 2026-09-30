# M51 Implementation Log

Status: draft

## Goal

Make post-send database recording failures visible in sender outcomes.

## Changes

- Added `sent_unrecorded` to `ExposureSendOutcome`.
- Added `failed_unrecorded` to `ExposureSendOutcome`.
- `ExposureSender` no longer returns `no_due_batch` when a post-send or post-failure DB write returns false.
- `ExposureSenderRunner` now reports `unrecordedCount` and stops draining after an unrecorded outcome.
- `send:once` exits nonzero if `unrecordedCount` is greater than 0.
- M37 audit with `-RequireSend` fails if `13-send-once.txt` contains an unrecorded outcome or positive `unrecordedCount`.
- `capture-runtime-evidence.ps1` preserves command output on nonzero exits instead of overwriting it with the wrapper error message.
- Added unit coverage for sent-unrecorded, failed-unrecorded, and runner stop behavior.
- Added `docs/m51-unrecorded-send-outcome.md`.

## Verification

- `sent_unrecorded` represents a Telegram side effect that was not recorded as sent.
- `failed_unrecorded` represents a Telegram send failure that was not recorded as failed.
- `failed_unrecorded` preserves the original Telegram failure in `reason` and `error`.
- Runner output exposes `unrecordedCount`.
- More batches are not drained after an unrecorded outcome.

## Boundary

M51 does not add automatic retry, stale lock recovery, or manual DB correction tooling.

Unrecorded outcomes remain operator stop/recovery conditions for M33/M44/M45 review.

M52 later aligned `exposure:once` with the same nonzero exit behavior.
