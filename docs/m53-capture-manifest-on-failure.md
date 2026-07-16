# M53 Capture Manifest On Failure

Status: draft

## Purpose

Preserve runtime evidence structure even when capture stops on the first failing command.

Before M53, `capture-runtime-evidence.sh` could stop after a failed captured step before writing `runtime-capture-manifest.json`. That made failure evidence harder to audit because the command output file existed, but the manifest could be missing.

## Behavior

`scripts/capture-runtime-evidence.sh` now:

- records the failing step output
- records the failing step in `runtime-capture-manifest.json`
- sets `stoppedByFailure`
- stores `failureMessage`
- exits nonzero

This does not make failed evidence pass. It makes failed evidence easier to inspect and audit.

## Operator Meaning

If `stoppedByFailure` is true:

- stop the runtime flow
- inspect the failed step output file
- inspect `runtime-capture-manifest.json`
- do not send Telegram messages
- rerun only after fixing the failed prerequisite or command

## Boundary

M53 does not continue past failures unless `--continue-on-failure` is explicitly used.

M53 does not change M18, M20, M21, or M37 pass criteria.
