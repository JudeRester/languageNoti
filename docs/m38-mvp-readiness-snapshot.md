# M38 MVP Readiness Snapshot

Status: current

Last verified: 2026-08-19

## Decision

M42 is Yellow and the project owner accepted M20 GO for one manually monitored, fixed-`Asia/Seoul`, seven-local-date Telegram pilot. Gate H readiness passes for that scope. M6 remains in progress until M46 daily evidence and final metrics are reviewed.

The 2026-07-23 run stopped after one represented date and is now classified as incomplete historical evidence. The owner authorized a separately bounded restart on 2026-08-19. Fresh preflight, build, 176/176 tests, static audit, database/bot identity checks, and sender diagnostics passed. At 16:37 KST one 18:30 sequence-2 batch was planned with six items and six carryover; the date becomes restart Day 1 only after an actual send. The user is active and recurring planning/sending remains disabled.

This decision is not approval for public, multi-user, multi-timezone, or recurring-scheduler operation.

## Proven

- Ubuntu 24.04, Bash 5.2, Node.js 22.23.1, npm 10.9.8
- PostgreSQL 16.14 through the dedicated `language_noti_app@language_noti` role
- six applied migrations, zero unresolved migrations, and preflight `ok: true`
- Prisma validate/generate/migrate, strict TypeScript build, and 176/176 tests
- clean commit `237a75c` runtime manifest with install, plan, send, and exposure steps
- runtime-base, DB-evidence, exposure-callback, pre-M42, and pre-M20 audits with zero required failures
- real Telegram command evidence plus reconciled user/settings/profile rows
- active German-to-Korean profile revision 3 with 12 manually confirmed custom senses
- one real six-item Telegram exposure sent once with message id recorded and six exposure events
- six opened events and one completed three-item Review with `known`, `unsure`, and `unknown`
- wrong-user, duplicate-answer, stale, and completed-session callback behavior checked against the same commit and live DB without mutation
- zero duplicate batch/message/answer, allowed-window, max-pings, or unrecorded-outcome violations
- `/today` reconciled to target 12, exposed 6, reviewed 3, carryover 0, backlog 0 for the evidence date
- pilot data notice sent and explicitly approved before real exposure activity
- previous full stop drill passed in approximately 29 seconds
- the qualification-run `/pause` persisted at that time and a simulated due-time claim returned no batch; the pilot user later resumed and is currently active
- M42 Yellow review found no immediate no-go item
- M20 owner approval recorded on 2026-07-23 after the manual and timezone scope was clarified
- pre-M20 backup created and verified before prior-date batch reconciliation
- the undelivered 2026-07-22 attempt-0 batch was preserved and marked `skipped(expired_learning_date)`; post-check sender risk is zero
- 24-lexeme/30-sense German-Korean corpus release remains immutable `shadow`; user display remains blocked

## Accepted Cautions

- `/remove` and `/resume` live proof comes from the earlier full Telegram command run; the implementations were unchanged except for the additive `/language` route and current tests still cover them.
- Negative callback ownership/idempotency paths used a same-commit live-DB handler smoke rather than a second real Telegram identity.
- The current stop record is a dated dry review plus pause-guard proof; the complete process-stop timing comes from the earlier 29-second drill.
- Planning has no recurring coordinator, but one-shot planning now excludes slots at or before one captured instant, preserves later canonical sequences, and recomputes capacity/carryover without catch-up compression.

## Pending

- due-time validation and guarded send of the planned 2026-08-19 18:30 candidate batch; do not send early
- seven separately bounded restart local dates of M46 daily evidence and final metrics, starting from the first actual send
- external human review and a new approved corpus release before corpus-backed German-Korean content is displayed
- timezone self-service, DST/timezone-change policy, and a user-local recurring coordinator before multi-timezone rollout
- M33 acceptance before any cron/systemd/worker scheduling

## Current Sequence

```text
M42 Yellow + M20 GO for one Asia/Seoul user
  -> confirm live user status, configured window, and sender risk 0
  -> use /resume only if the user is paused
  -> plan while at least one configured slot remains strictly in the future
  -> inspect local/UTC slots and sender state
  -> send only at intended due slots
  -> record M46 evidence for seven local dates
  -> review final metrics and decide continue / revise / stop
```

## Environment And Time Boundary

Docker/Podman and PowerShell are absent and are not blockers. Docker is optional; Linux/Bash with reachable PostgreSQL and host `psql` is canonical.

There is no server-wide or country-wide learning day. Planning and sending use each user's IANA timezone. The current GO fixes the only pilot user to `Asia/Seoul`; see [User-Local Planning and Timezone Policy](./timezone-planning-policy.md).

## References

- [Documentation Index](./README.md)
- [MVP Milestones](../Projects/Telegram%20SRS%20Bot/MVP%20Milestones.md)
- [Verification Gates](../Projects/Telegram%20SRS%20Bot/Verification%20Gates.md)
- [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md)
- [System Flow and Architecture](./system-flow-and-architecture.md)
