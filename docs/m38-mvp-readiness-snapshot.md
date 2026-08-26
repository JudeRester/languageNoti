# M38 MVP Readiness Snapshot

Status: current

Last verified: 2026-08-26

## Decision

M42's earlier Yellow and M20 manual GO produced a technically correct single send but did not produce a sustainable seven-date run. The 2026-08-19 through 2026-08-25 result is `incomplete/revise`; M6 remains incomplete and another run under the same manual arrangement is not authorized.

The 2026-08-19 guarded send delivered six items once with all sender safety checks passing. The next six intended dates have no evidence, opened and Review counts stayed zero, and final user feedback is absent. PostgreSQL and Telegram identity still pass on 2026-08-26, sender risk is zero, and the user is active, but the polling process was not running at the check.

This decision is not approval for public, multi-user, multi-timezone, or recurring-scheduler operation.
Command/callback polling was restored later on 2026-08-26 as an enabled, active systemd user service with zero restarts and no Language Noti timer. Because `Linger=no`, post-logout or pre-login reboot persistence is not yet guaranteed. This changes runtime availability only; it does not authorize planning or sending.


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

- decide whether terminal-persistent user-manager polling is sufficient or explicitly approve host linger for post-logout/reboot operation
- decide and verify daily operator coverage or complete M33 before another seven-date run
- collect final user feedback before any M6 completion decision
- external human review and a new approved corpus release before corpus-backed German-Korean content is displayed
- timezone self-service, DST/timezone-change policy, and a user-local recurring coordinator before multi-timezone rollout
- M33 acceptance before any cron/systemd/worker scheduling

## Current Sequence

```text
2026-08-19–25 run closed incomplete/revise
  -> command/callback polling restored without planner/sender timers
  -> decide whether user-manager lifetime is sufficient or enable linger deliberately
  -> define daily operator coverage or accept and implement M33
  -> obtain a new explicit run decision
  -> only then plan or send a new pilot date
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
