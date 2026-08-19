# Implementation Plan

Status: active — pilot verification phase

## Objective

Prove that the implemented notification-learning loop is safe and usable for one 7-day pilot.

## Completed Implementation

- M0-M5 product capabilities
- M7-M13 persistence and callback slices
- Linux/Bash runtime and evidence tooling
- PostgreSQL migration and application preflight
- strict TypeScript build and 176 automated tests
- clean-commit `runtime-base` evidence

## Verification Progress

### Phase 1 — Telegram Command Proof (complete)

- start the bot against the sandbox token
- run command smoke for user, vocabulary, settings, today, pause, and resume
- capture redacted screenshots/logs
- capture user/settings/vocabulary DB rows

Exit: Gate B passes.

### Phase 2 — Plan And Send Proof (complete)

- run `plan:once`
- verify scheduled batches, items, windows, and idempotency
- run sender-state diagnostics
- run one sandbox `send:once`
- reconcile Telegram message and DB outcome

Exit: Gates C and D pass with no sender risk.

### Phase 3 — Callback And Review Proof (complete)

- exercise read-only and Review CTA
- exercise hint, answer, completion, exit, stale, repeated, and wrong-user paths
- capture exposure and Review DB snapshots

Exit: Gates E and F pass.

### Phase 4 — Readiness Decision (complete)

- Gate G carryover/weak priority reconciled
- M18 and M21 evidence reconciled
- stop drill and data notice passed; no sender recovery required
- one clean manifest-backed real plan/send/exposure/callback path reconciled
- M42 reviewed as Yellow with no immediate no-go item
- project owner accepted M20 GO for one manually monitored `Asia/Seoul` user

Exit: Gate G passes and Gate H is either explicit go or documented no-go.

### Phase 5 — Seven-Day Pilot (in progress; July run incomplete, restart authorized 2026-08-19)

- keep recurring scheduling disabled unless M33 is separately accepted
- use the approved user-local manual/operator path; plan only canonical slots strictly after the captured planning instant and never create a catch-up burst
- record M46 daily evidence
- stop immediately on any Verification Gates stop condition

Exit: M6 completion decision and final metrics.

## Out Of Scope For v0.1

- standalone `/review`
- AI-generated learning content
- web dashboard
- multi-user public launch
- recurring scheduler activation before M33
