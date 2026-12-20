# Next Runtime Steps

Status: current — production scheduler active for allowlisted users; M6 product acceptance remains incomplete

Last verified: 2026-10-01 KST on Linux/Bash, PostgreSQL 16, live DB state, and systemd user units. Production scheduler code passed TypeScript build, 360/360 tests, static audit, rendered-unit verification, and live idempotency checks.

The seven-day one-user run completed at the runtime level. Final feedback reported low pressure and a preference for three notifications per day, but identified read-only card disappearance and Review source-card meaning exposure. The two UX fixes plus the fail-closed Review card replacement are now **code-complete and automated-verified** (2026-09-28: `tsc --noEmit` clean, `vitest run` 186/186). M6 remains incomplete because those fixes still need **user-visible acceptance** on a real Telegram client and the historical 50% Review-start criterion is not yet resolved. No new pilot or public rollout is authorized. See [M6 Remaining Work — Detailed Context (2026-09-28)](./docs/m6-remaining-work-context-2026-09-28.md).

Docker remains optional. Use the configured PostgreSQL database through DATABASE_URL and host psql.

## 1. Current Live State

- Pilot boundary: all seven Asia/Seoul dates represented.
- Delivery: 26/26 planned due batches sent; 84 exposure events.
- Interaction: 66 opened items; four completed Review sessions and 12 answers.
- Safety: zero failed/skipped boundary batches, duplicate sends/answers, window violations, max-pings violations, carryover, or backlog.
- Pilot user data: deleted; no active profile or custom vocabulary remains.
- Pilot coordinator: timer disabled and inactive after the fixed end boundary.
- Telegram polling: enabled and active; it serves commands and callbacks only.
- Production scheduler: `language-noti-scheduler.timer` enabled and active since 2026-10-01, invoking user-local planning and due-batch sending one minute after each completed run.
- Activation result: two users planned, three future batches and 15 items created, zero immediate sends, and repeated ticks created zero duplicates.
- Sender state: zero stale, failed, due, duplicate, or policy-violation risks immediately before activation.
- Host boundary: `Linger=no`; the timer runs while the user manager is active, but logout/reboot-independent startup requires the root command `loginctl enable-linger jude`.

See [Pilot Run Closure — 2026-08-27](./docs/pilot-run-closure-2026-08-27.md) for the redacted result and evidence hashes.

## 2. Immediate Product Work

Items 1-3 are **code-complete and automated-verified** (2026-09-28: `npm run build`
clean, `npm test` 186/186). What remains for them is user-visible acceptance on a real
Telegram client; the automated behavior is pinned by tests in
`tests/exposure/callback-handler.test.ts`, `tests/bot/grammy-bot.test.ts`, and
`tests/review/callback-handler.test.ts`.

1. [code done — needs user-visible acceptance] Read-only UX fix: preserve card text,
   remove buttons, and show a recorded callback alert. Implemented as the `clear_markup`
   action in `src/exposure/callback-handler.ts` applied by `src/bot/grammy-bot.ts`.
2. [code done — needs user-visible acceptance] Review entry replaces the source exposure
   card with the hidden-meaning recall prompt. Implemented as the `edit_only` action; the
   recall prompt does not include the source meaning.
3. [code done — needs user-visible acceptance] Review source-card replacement stays
   fail-closed: edit failure produces only a retry alert ("Review could not open. Tap
   again.") and reuses the persisted session; no fallback reply is sent below visible
   source meanings.
4. [open decision] Resolve the Review-start criterion explicitly: keep 50%, replace it
   with a justified optional-review metric, or redesign the CTA before another pilot.
5. [open approval] Obtain explicit scope approval before deleting the entire ignored
   evidence tree; the pilot DB data is already deleted.
6. [open procedure] Complete a dated operator stop drill before any future unattended
   pilot.

Detailed context and decision options for items 4, 5, and 6 are in
[M6 남은 작업 — 상세 컨텍스트 (2026-09-28, 한글)](./docs/m6-remaining-work-context-2026-09-28.ko.md)
(영문: [M6 Remaining Work — Detailed Context](./docs/m6-remaining-work-context-2026-09-28.md)).

Until items 4-6 are recorded and the UX fixes are accepted on a real client, the current
M20 outcome is revise and M6 remains incomplete.

7. [planned — not started] SRS scheduling change: Node 24 upgrade, daily new-word
   quota, ladder/FSRS intervals behind `SRS_SCHEDULING_ENABLED`/`SRS_POLICY`, and a
   4-level Review rating. Read the handoff section first:
   [SRS 스케줄링 구현 계획 — 0. 작업자 인계 맥락](./docs/srs-scheduling-plan-2026-11-04.md#0-작업자-인계-맥락).
   Service restarts, live migrations, and flag activation each need explicit approval.

Review finding: pressing `3개만 점검` left the exposure card and its meanings visible above the recall prompt, so the pre-reveal check was not valid. The code fix (item 2) now replaces the source card in place; this needs on-client confirmation.

## 3. Safe Runtime Checks

These commands are diagnostic and do not plan or send:

    cd languageNoti
    source ./scripts/load-env.sh .env
    git status --short --branch
    pg_isready -d "$PSQL_DATABASE_URL"
    npm run preflight
    ./scripts/check-sender-state.sh --env .env --fail-on-risk
    systemctl --user is-active language-noti-bot.service
    systemctl --user is-enabled language-noti-pilot.timer
    systemctl --user is-active language-noti-pilot.timer
    systemctl --user is-enabled language-noti-scheduler.timer
    systemctl --user is-active language-noti-scheduler.timer
    systemctl --user list-timers language-noti-scheduler.timer

Expected: database ready, preflight pass, sender risk zero, bot service active, historical pilot timer disabled/inactive, and production scheduler enabled/active.

Do not manually run `plan:once`, `send:once`, or `exposure:once` while the production timer is active. Use the documented timer stop procedure before manual scheduler work.

## 4. Evidence And Decision Boundary

The ignored local evidence folder is:

    evidence/mvp-20260827-020502-m6-pilot-20260827

It contains the completed daily log, final metrics, post-pilot decision, and aggregate M21 files 34-37. The tracked closure contains hashes but no Telegram identifiers.

Evidence gaps retained honestly:

- pre-reveal Review validity requires acceptance of the source-card replacement fix;
- pilot DB data is deleted, but whole-tree deletion of ignored local evidence needs explicit broader approval;
- run-local M42 matrix incomplete;
- dated stop drill incomplete;
- some preflight Telegram/callback evidence referenced from earlier accepted packs;
- daily Telegram screenshots not collected.

## 5. Future Pilot Gate

A future run requires a new boundary and decision. Before activation:

- define the product hypothesis and success thresholds without conflicting criteria;
- confirm one active user/profile, timezone, vocabulary source, and explanation language;
- decide notification frequency based on this runs declining opens and low Review starts;
- enable linger only if unattended host continuity is required;
- rerun migrations, preflight, build, tests, static audit, sender checks, and the stop drill;
- create a fresh evidence folder and do not mix prior-run metrics;
- preserve the fail-closed, one-due-batch, no-automatic-retry safety contract unless separately redesigned and reviewed.

The production coordinator covers current allowlisted users with arbitrary stored IANA timezones. Unrestricted public signup, timezone self-service, and downtime catch-up remain outside the current release boundary.

## References

- [Pilot Run Closure — 2026-08-27](./docs/pilot-run-closure-2026-08-27.md)
- [M6 Remaining Work — Detailed Context (2026-09-28)](./docs/m6-remaining-work-context-2026-09-28.md)
- [M6 Pilot Runbook](./docs/pilot-runbook.md)
- [M20 Pilot Readiness Gate](./docs/pilot-readiness-gate.md)
- [M46 Pilot Daily Evidence](./docs/pilot-daily-evidence.md)
- [System Flow and Architecture](./docs/system-flow-and-architecture.md)
- [User-Local Planning and Timezone Policy](./docs/timezone-planning-policy.md)
- [Production Exposure Scheduler](./docs/production-scheduler.md)
