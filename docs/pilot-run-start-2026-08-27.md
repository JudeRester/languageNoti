# Pilot Run Start — 2026-08-27

Status: historical activation record; run closed `revise`

## Boundary

- User-local timezone: `Asia/Seoul`
- Run dates: 2026-08-27 through 2026-09-02
- Runtime commit: `55a40c3a5ebcfc36ca3ce83b6341531afa35fc12`
- Local evidence: `evidence/mvp-20260827-020502-m6-pilot-20260827`
- Scope: one active user, one active `de -> ko` profile, 12 reviewed manual/custom senses
- Settings at activation: target 12, window 16:00–21:00, maximum two pings/day

Historical July and 2026-08-19 runs remain excluded. Planning does not count as a represented pilot day; the first actual send establishes Day 1.

## Work Completed Before Activation

- Closed the 2026-08-19 through 2026-08-25 run as `incomplete/revise` with one of seven represented dates.
- Added a tracked redacted closure and verified all six local evidence SHA-256 values.
- Restored Telegram command/callback polling as an enabled systemd user service without planner or sender timers.
- Added a narrow M33 coordinator because repeated manual operation failed seven-day continuity.
- Limited each run to one active `Asia/Seoul` user and at most one due batch.
- Added five-minute triggering, overlap rejection, preflight, pre/post sender-risk checks, no automatic retry, no missed-tick replay, and persistent fail-closed timer disablement.
- Enforced the final 2026-09-02 local date in the runtime.
- Added five coordinator behavior tests covering the date boundary, two risk audits, one-batch contract, overlap, and scope failure.
- Passed build, 181/181 tests, static audit with zero failures/warnings, systemd unit verification, runtime precheck, and independent review.

## Activation Result

- Telegram polling service: active.
- Pilot timer: enabled and active, five-minute interval.
- First coordinator run: success.
- 2026-08-27 plan: two scheduled six-item batches at 16:00 and 18:30 KST.
- Exposure events at activation: zero; nothing was sent early.
- Daily state at activation: target 12, exposed 0, reviewed 0, carryover 0, backlog 0.
- Sender risks: zero.
- Docker: not required; host PostgreSQL 16 is used.

## Remaining Host Requirement

`Linger=no` remains because enabling it requires the host user's sudo password. The timer works while the systemd user manager remains active, but logout/reboot continuity is not guaranteed until the owner runs:

```bash
sudo loginctl enable-linger "$USER"
loginctl show-user "$USER" -p Linger
```

Expected result: `Linger=yes`.
Until then, this is attended interim operation while the current user manager remains alive. Logout/reboot continuity is not claimed, and an interruption must be recorded without catch-up.


## Closure Result

The run completed all seven local dates: 26/26 due batches, 84 exposure items, 66 opens, 12 Review answers, and zero recorded safety violations. The timer disabled itself after the end boundary. Product acceptance remains incomplete because final feedback identified read-only card disappearance and Review meaning exposure and Review started for only 4/26 batches. See [Pilot Run Closure — 2026-08-27](./pilot-run-closure-2026-08-27.md).

The `Linger=no` risk did not interrupt this boundary; it remains relevant only before a future unattended run. No new run is authorized.

## Why A Pilot Is Required

Automated tests prove contracts such as idempotency, time-window guards, callback ownership, and carryover calculations. They cannot prove the product works comfortably in ordinary life.

The seven-day pilot measures what code-only verification cannot:

- whether notifications arrive reliably across several real local dates;
- whether the frequency and wording feel useful rather than pressuring;
- whether users read exposures or voluntarily start Review;
- whether carryover and backlog stay bounded under real behavior;
- whether pause, settings, downtime, and operational recovery remain understandable;
- whether the learning loop is worth continuing before corpus expansion or public rollout.

M6 therefore remains incomplete until at least four of seven dates contain real exposures, all safety violations remain zero, final backlog stays bounded, and final user feedback is recorded.
