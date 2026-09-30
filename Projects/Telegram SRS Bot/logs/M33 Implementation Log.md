# M33 Implementation Log

Status: implemented

## 2026-06-12

Documented the scheduler readiness decision before enabling recurring sending.

## Completed Work

- Added `docs/m33-scheduler-readiness-decision.md`.
- Documented that the 1-user pilot should stay on manual `plan:once` / `send:once`.
- Recorded the current sender boundary:
  - atomic due batch claim
  - lock owner guarded sent/failed writes
  - failure reason and `retry_after` metadata in `last_error`
  - no automatic failed-batch retry
  - no stale `sending` lock recovery
- Defined go/no-go criteria for recurring scheduling.
- Defined manual stale `sending` lock policy.
- Added failure handling policy for blocked, rate-limited, network, and unknown Telegram failures.

## Decision

Recurring scheduling remains deferred.

The MVP pilot should prefer one explicit planning operation and one explicit sending operation per day until runtime evidence proves the send path and an operator accepts recurring risk.

## Verification

Documentation-only milestone.

Runtime verification remains pending because this workspace does not expose Node.js, npm, Docker/PostgreSQL, or a Telegram sandbox bot.

## Follow-up

1. Add runtime evidence for M18/M20/M21.
2. Decide whether stale `sending` recovery should be manual-only or implemented as an explicit operator job.
3. Only then choose the recurring trigger, such as node-cron, VPS cron, GitHub Actions, or another external scheduler.
