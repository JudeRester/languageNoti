# M75 Sender Safety Static Audit

Status: draft

## Purpose

Catch drift in the sender safety contracts that protect the MVP from hidden Telegram/DB mismatch states.

The MVP treats unrecorded sender outcomes as stop conditions:

- Telegram send succeeded but the DB sent-state write was not recorded
- Telegram send failed but the DB failed-state write was not recorded

## Behavior

`scripts/static-contract-audit.sh` now checks:

- `src/exposure/sender-types.ts`
- `src/exposure/sender.ts`
- `src/exposure/prisma-sender-repository.ts`
- `src/exposure/sender-runner.ts`
- `src/jobs/sender-run-exit.ts`
- `src/jobs/send-once.ts`
- `src/jobs/exposure-once.ts`

Required static contracts:

- `sent_unrecorded` and `failed_unrecorded` outcome types exist
- sender code returns those outcomes instead of hiding them as `no_due_batch`
- due-batch claims join current user settings and require the batch learning date to match the user's current local date
- due-batch claims require the user's current local time to be within the configured allowed window
- `failed_unrecorded` preserves the original failure reason and DB recording error context
- sender runner exposes and increments `unrecordedCount`
- sender runner stops draining after an unrecorded outcome
- shared sender run exit helper fails runs with `unrecordedCount > 0`
- `send:once` and `exposure:once` both use the shared helper and set nonzero exit code on unrecorded outcomes
- `exposure:once` still runs planning before sending

## Boundary

M75 is static triage only.

It does not prove Telegram delivery, database writes, PostgreSQL timezone behavior in a real runtime, process exit behavior, duplicate-send prevention, M18, M20, or pilot readiness.

Those still require tests and real runtime evidence.
