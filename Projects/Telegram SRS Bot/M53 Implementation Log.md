# M53 Implementation Log

Status: draft

## Goal

Make runtime capture write `runtime-capture-manifest.json` even when it stops on the first failed command.

## Changes

- Wrapped capture steps in a top-level stop-and-record flow.
- Added `stoppedByFailure` to the runtime capture manifest.
- Added `failureMessage` to the runtime capture manifest.
- Kept nonzero exit behavior when a captured step fails.
- Added `docs/m53-capture-manifest-on-failure.md`.

## Verification

- A missing runtime command should still produce its output file.
- `runtime-capture-manifest.json` should still be written.
- The manifest should mark `stoppedByFailure: true`.
- The capture script should still exit nonzero.

## Boundary

M53 does not treat failed runtime evidence as passing.

It only preserves manifest evidence when failure happens.
