# M38 MVP Readiness Snapshot

원 작업 ID: M38

Status: current

Last verified: 2026-09-07 UTC; re-verified 2026-09-28 (build, 186/186 tests, preflight `ok: true`, sender risk 0, static audit restored to 0 failures/0 warnings, bot polling started)

## Operational State — 2026-09-28

- `language-noti-bot.service`: enabled and active; commands and callbacks only, no planner or sender timer installed.
- Pilot coordinator timer: still disabled and inactive.
- preflight `ok: true`; six migrations applied, zero unresolved.
- Sender state: zero risks.
- Tooling fix: `scripts/lib/common.sh` now falls back to `grep -E` when `ripgrep` is absent. Without it a missing `rg` silently bypassed the install-time send-path guard and made the static audit report 56 false failures. See [Linux Runtime Standard](./linux-runtime-standard.md).
- Access control: the bot still has no user allowlist; any Telegram user can `/start` and create a user row. Must be resolved before any public operation.

## Decision

The 2026-08-27 through 2026-09-02 run is closed `revise`. Its narrow M33 coordinator achieved seven-day technical continuity: 7/7 active dates, 26/26 due batches, 84 exposure items, 66 opens, 12 Review answers, and zero recorded safety violations. The timer disabled itself at the run boundary; Telegram polling was later disabled before the requested data deletion.

M6 product acceptance remains incomplete. Final feedback reports an acceptable experience and pressure 1/5, a preference for three pings/day, and two Telegram UX defects: read-only card disappearance and Review source-card meaning exposure. Those defects are now fixed in code and automated-verified (2026-09-28: build clean, 186/186 tests); what remains is user-visible acceptance on a real client. Review started for 4/26 batches (15.4%, a per-batch measure); the historical 50% target is unresolved and its denominator is itself undefined (per-batch in the M20 gate vs per-day in the Event Tracking Spec and `src/pilot/simulation.ts`), and the value only gates the simulation `mvpReady` boolean with no runtime effect. No new pilot, public rollout, multi-user scheduler, or multi-timezone scheduler is authorized. See [Pilot Run Closure — 2026-08-27](./pilot-run-closure-2026-08-27.md) and [M6 Remaining Work Context](./m6-remaining-work-context-2026-09-28.md).

## Proven

- Ubuntu 24.04, Bash 5.2, Node.js 22.23.1, npm 10.9.8
- PostgreSQL 16.14 through the dedicated `language_noti_app@language_noti` role
- six applied migrations, zero unresolved migrations, and preflight `ok: true`
- Prisma validate/generate/migrate, strict TypeScript build and 181/181 tests at the qualification boundary; the 2026-09-07 UX revision passes 186/186 tests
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
- the qualification-run `/pause` persisted at that time and a simulated due-time claim returned no batch; the pilot user later resumed for the completed run and was deleted on request on 2026-09-07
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

- accept both the read-only preservation and Review source-card replacement fixes on a real Telegram client; the code is complete and automated-verified (2026-09-28: build clean, 186/186 tests), so this is user-visible acceptance, not implementation
- resolve or redesign the historical Review-start success threshold
- confirm on a real client that Review no longer leaves source meanings visible above the recall prompt (the in-place source-card replacement is implemented)
- obtain explicit scope approval before deleting the whole ignored evidence tree; pilot DB data is already deleted
- complete a dated stop drill and enable host linger before a future unattended run
- obtain external human review and a new approved corpus release before corpus-backed German-Korean display
- define timezone self-service, DST/timezone-change, downtime, and general multi-user scheduling policies

Decision options and evidence for the Review-start threshold, evidence-tree deletion scope, and dated stop drill are collected in [M6 Remaining Work — Detailed Context (2026-09-28)](./m6-remaining-work-context-2026-09-28.md).

## Current Sequence

```text
2026-08-27–09-02 run closed revise
  -> technical continuity and safety passed
  -> feedback collected; UX defect and product threshold unresolved
  -> DB data deleted and services disabled; local evidence purge approval pending
  -> new dated gate required before any further pilot
```

## Environment And Time Boundary

Docker/Podman and PowerShell are absent and are not blockers. Docker is optional; Linux/Bash with reachable PostgreSQL and host `psql` is canonical.

There is no server-wide or country-wide learning day. Planning and sending use each user's IANA timezone. The current GO fixes the only pilot user to `Asia/Seoul`; see [User-Local Planning and Timezone Policy](./timezone-planning-policy.md).

## References

- [Documentation Index](./README.md)
- [M6 Remaining Work — Detailed Context (2026-09-28)](./m6-remaining-work-context-2026-09-28.md)
- [MVP Milestones](../Projects/Telegram%20SRS%20Bot/MVP%20Milestones.md)
- [Verification Gates](../Projects/Telegram%20SRS%20Bot/Verification%20Gates.md)
- [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md)
- [System Flow and Architecture](./system-flow-and-architecture.md)
