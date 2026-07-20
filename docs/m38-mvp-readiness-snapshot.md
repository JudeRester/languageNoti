# M38 MVP Readiness Snapshot

Status: current

Last verified: 2026-07-20

## Decision

M6 Pilot Readiness is no-go. M42 is Red, M20 explicitly records no-go, the user is active after an explicit `/resume`, polling is active on the migrated code, and recurring scheduling remains disabled.

M0-M5 product capabilities, M7-M13 technical slices, and multilingual D-01 through D-08 are implemented. Gates A-G, M18, M21, consent, and operator stop control pass; three strict real-Telegram current-manifest provenance requirements remain.

## Proven

- Ubuntu 24.04, Bash 5.2, Node.js 22.23.1, npm 10.9.8
- PostgreSQL 16.14 through `language_noti_app@language_noti`
- six applied migrations and zero unresolved migrations
- Prisma validate/generate/migrate
- application preflight `ok: true`
- strict TypeScript build
- 167/167 automated tests
- Linux static contract audit with zero failures and warnings
- clean-worktree runtime capture
- `runtime-base` evidence audit with zero required failures
- sender-state diagnostic with no observed risk rows
- Gate B full Telegram command smoke with a confirmed user-visible `/today` response
- matching `users`, `user_settings`, and `vocabulary_items` snapshots
- Gate C future-slot planning, repeated-run idempotency, and matching batch/item/daily-state snapshots
- Gate D user-visible Telegram delivery, sent-state reconciliation, and repeated-run duplicate prevention
- Gate E read-only/Review CTA persistence plus repeated, stale, missing-batch, and wrong-user safety
- Gate F hint, exit, full three-answer completion, response-time persistence, and stale/wrong-user safety
- Gate G controlled next-day weak-priority ordering, duplicate-signal collapse, planner idempotency, and `/today` reconciliation
- sender policy snapshots for planned batches, current max-pings claim protection, and historical diagnostics with risk 0
- pilot data notice sent and approved
- M18 smoke reconciliation and M21 `db-evidence` audit with zero required failures
- timed stop drill passed in approximately 29 seconds with paused DB state, polling stopped, and the pending batch unsent
- M42 Red and M20 no-go decision records completed
- verified backup restore, exact user/settings preservation hashes, and previous-code rollback preflight
- multilingual profile/sense/snapshot migration deployed with stale-profile sender protection
- 24-lexeme/30-sense German-Korean corpus release imported as immutable `shadow`; user display remains blocked
- live-DB synthetic de-ko plan/send-record/Review canary passed with zero external Telegram calls and complete cleanup
- real user is active after `/resume`, with `de -> ko` scheduled for 2026-07-21, English fallback off, and zero learning rows

The local evidence folder is intentionally ignored by Git. Its existence does not replace portable Telegram screenshots, DB snapshots, or a signed-off M20 decision.

## Pending

- current manifest plan/send/exposure step records
- current manifest `includeSend` and `includeExposureOnce`
- new M42/M20 review after those three provenance failures are cleared
- external human review and a new approved corpus release before German-Korean seed content can be shown
- M46 seven-day pilot metrics

## Current Sequence

```text
User is active with no batches and recurring scheduling disabled
  -> choose a controlled same-day override or wait for the next local date
  -> de -> ko profile becomes eligible
  -> controlled same-commit manifest recapture
  -> pre-M42/pre-M20 audits pass
  -> reconsider M42 and M20
  -> M6 pilot only after go
```

## Environment Position

Docker/Podman and PowerShell are absent and are not blockers. Docker is optional; Linux/Bash with reachable PostgreSQL and host `psql` is canonical.

## References

- [Documentation Index](./README.md)
- [MVP Milestones](../Projects/Telegram%20SRS%20Bot/MVP%20Milestones.md)
- [Verification Gates](../Projects/Telegram%20SRS%20Bot/Verification%20Gates.md)
- [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md)
