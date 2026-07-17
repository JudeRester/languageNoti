# M38 MVP Readiness Snapshot

Status: current

Last verified: 2026-07-17

Verified commit: `236f416026583156428ff6759dc553024332c3f4`

## Decision

M6 Pilot Readiness is no-go. Recurring scheduling remains disabled.

M0-M5 product capabilities and M7-M13 technical slices are implemented. Gates A-D pass, but callback and pilot evidence are incomplete.

## Proven

- Ubuntu 24.04, Bash 5.2, Node.js 22.23.1, npm 10.9.8
- PostgreSQL 16.14 through `language_noti_app@language_noti`
- one applied migration and zero unresolved migrations
- Prisma validate/generate/migrate
- application preflight `ok: true`
- strict TypeScript build
- 151/151 automated tests
- Linux static contract audit with zero failures and warnings
- clean-worktree runtime capture
- `runtime-base` evidence audit with zero required failures
- sender-state diagnostic with no observed risk rows
- Gate B full Telegram command smoke with a confirmed user-visible `/today` response
- matching `users`, `user_settings`, and `vocabulary_items` snapshots
- Gate C future-slot planning, repeated-run idempotency, and matching batch/item/daily-state snapshots
- Gate D user-visible Telegram delivery, sent-state reconciliation, and repeated-run duplicate prevention

The local evidence folder is intentionally ignored by Git. Its existence does not replace portable Telegram screenshots, DB snapshots, or a signed-off M20 decision.

## Pending

- remaining Gates E/F read-only, hint, full completion, and stale callback smoke
- Gate G carryover/weak-priority reconciliation
- M18 checklist and complete M21 DB evidence
- M42 operator matrix
- M20 go/no-go
- M46 seven-day pilot metrics

## Current Sequence

```text
Finish Exposure/Review callbacks
  -> DB evidence audit
  -> M42
  -> M20
  -> M6 pilot
```

## Environment Position

Docker/Podman and PowerShell are absent and are not blockers. Docker is optional; Linux/Bash with reachable PostgreSQL and host `psql` is canonical.

## References

- [Documentation Index](./README.md)
- [MVP Milestones](../Projects/Telegram%20SRS%20Bot/MVP%20Milestones.md)
- [Verification Gates](../Projects/Telegram%20SRS%20Bot/Verification%20Gates.md)
- [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md)
