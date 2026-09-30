# Implementation Plan

Status: active — post-pilot revision phase

## Objective

Prove that the implemented notification-learning loop is safe and usable for one 7-day pilot.

## Completed Implementation

- M0-M5 product capabilities
- M7-M13 persistence and callback slices
- Linux/Bash runtime and evidence tooling
- PostgreSQL migration and application preflight
- strict TypeScript build and 181 automated tests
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

### Phase 5 — Seven-Day Pilot (runtime complete; product revise)

- represented all seven Asia/Seoul dates with the accepted fixed one-user coordinator
- sent 26/26 due batches and 84 exposure items
- recorded 66 opens, four completed Review sessions, and 12 answers
- observed zero delivery, duplicate, window, max-pings, carryover, or backlog violations
- disabled the timer automatically after the fixed boundary
- collected low-pressure feedback and identified the read-only card-disappearance and Review meaning-leak defects; retained incomplete run-local M42/stop-drill records and the 15.4% Review-start rate as gaps

Exit: technical continuity passed; M6 remains incomplete and the final decision is `revise`.

### Phase 6 — Product Revision (current)

- accept both Telegram card-flow fixes on a real client; they are code-complete and automated-verified (2026-09-28: build clean, 186/186 tests), so this is user-visible acceptance, not implementation
- resolve the historical Review-start criterion; first fix its denominator (per-batch M20 gate vs per-day Event Tracking Spec/`simulation.ts`), noting the value only gates the simulation `mvpReady` boolean and has no runtime effect
- clarify Review-flow comprehension and finish local evidence deletion scope
- require a new dated gate before another pilot

See [M6 Remaining Work Context](../../docs/m6-remaining-work-context-2026-09-28.md).

## Out Of Scope For v0.1

- standalone `/review`
- AI-generated learning content
- web dashboard
- multi-user public launch
- general recurring scheduler activation without a new M33/M20 decision
