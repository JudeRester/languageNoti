# M52 Implementation Log

Status: draft

## Goal

Make `exposure:once` fail on unrecorded sender outcomes the same way `send:once` does.

## Changes

- Added `src/jobs/sender-run-exit.ts`.
- Updated `send:once` to use the shared sender run exit helper.
- Updated `exposure:once` to set a nonzero exit code when `sent.unrecordedCount` is greater than 0.
- M37 audit with `-RequireExposureOnce` now fails on unrecorded outcomes in `38-exposure-once.txt`.
- Added unit coverage for the shared helper.
- Added `docs/m52-exposure-once-unrecorded-exit.md`.

## Verification

- Clean sender runs do not trigger failure.
- Sender runs with `unrecordedCount > 0` trigger failure.
- Exposure-once evidence containing unrecorded sender output fails the audit.

## Boundary

M52 does not implement automatic retry, stale-lock recovery, or DB correction.

Unrecorded outcomes remain operator stop/recovery conditions.
