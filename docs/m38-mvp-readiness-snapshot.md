# M38 MVP Readiness Snapshot

Status: current

Last verified: 2026-08-27

## Decision

M42's earlier Yellow and M20 manual GO produced technically correct single sends but not sustainable seven-date continuity. The owner has now authorized a separate 2026-08-27 through 2026-09-02 run using the narrow one-user M33 coordinator. M6 remains incomplete until this run's metrics and feedback are reviewed.

The 2026-08-19 guarded send delivered six items once with all sender safety checks passing. The next six intended dates have no evidence, opened and Review counts stayed zero, and final user feedback is absent. PostgreSQL and Telegram identity still pass on 2026-08-26, sender risk is zero, and the user is active, but the polling process was not running at the check.

This decision is not approval for public, multi-user, multi-timezone, or recurring-scheduler operation.
Command/callback polling and the pilot timer are active. The first coordinator run created two future six-item batches for 16:00 and 18:30 KST, sent nothing early, and left sender risk at zero. `Linger=no` remains the only host-lifetime gap.


## Proven

- Ubuntu 24.04, Bash 5.2, Node.js 22.23.1, npm 10.9.8
- PostgreSQL 16.14 through the dedicated `language_noti_app@language_noti` role
- six applied migrations, zero unresolved migrations, and preflight `ok: true`
- Prisma validate/generate/migrate, strict TypeScript build, and 181/181 tests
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
- The accepted coordinator remains limited to one fixed-timezone user; general multi-user, DST, timezone-change, and automatic recovery policies are not implemented.

## Pending

- owner enables host linger for logout/reboot continuity
- collect all seven local-date logs without combining historical runs
- collect final user feedback before any M6 completion decision
- external human review and a new approved corpus release before corpus-backed German-Korean content is displayed
- timezone self-service, DST/timezone-change policy, and a user-local recurring coordinator before multi-timezone rollout
- broader M33 acceptance before any other cron/systemd/worker scheduling

## Current Sequence

```text
new 2026-08-27–09-02 run authorized
  -> coordinator committed, evidence boundary created, timer active
  -> attended interim operation while Linger=no
  -> owner enables linger before unattended logout/reboot continuity
  -> first actual send establishes Day 1
  -> collect seven dates, final feedback, and M46 metrics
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
