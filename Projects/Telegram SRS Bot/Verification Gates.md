# Verification Gates

Status: active — Linux/Bash runtime standard

## Purpose

Define the evidence required before calling the Telegram SRS bot MVP complete enough for a 1-user pilot.

This document reflects the current implementation and Linux evidence tooling:

- User commands: `/start`, `/help`, `/add`, `/remove`, `/list`, `/today`, `/settings`, `/pause`, `/resume`
- Compatibility alias: `/archive` may behave like `/remove`, but it is not required MVP evidence
- Exposure review starts from Telegram exposure CTA callbacks, not from a standalone `/review` command
- Runtime verification is still pending because the current workspace lacks Node.js/npm, a confirmed PostgreSQL server connection, `.env`, and a Telegram sandbox token
- Evidence tooling now includes M30, M34, M36, M37, M42-M49, and M59-M81 helpers, but these helpers do not replace real runtime or Telegram evidence
- Docker is optional and does not participate in the pass/fail decision

## Evidence Levels

- Unit evidence: local or CI test output for pure logic and repository adapter behavior
- Runtime evidence: `npm run preflight`, migrations, build, and test output in a real Node/PostgreSQL runtime
- Telegram smoke evidence: screenshots or redacted logs from a sandbox Telegram bot
- DB evidence: redacted SQL snapshots from the runtime database
- Pilot evidence: 7-day operator notes and metrics after M18 and M20 pass

Diagnostics from `scripts/preflight-diagnostics.sh` are blocker triage only. They do not prove runtime readiness.

## MVP Completion Rule

MVP is not complete until all of these are true:

- M18 smoke checklist passes in a real runtime.
- M20 go criteria pass for the 1-user pilot.
- M21 evidence pack exists for the tested commit.
- M42 operator matrix is completed with no unresolved no-go item.
- No M20 no-go criterion is true.
- No stop condition is already known and unresolved.

## Gate A: Runtime Foundation

Required evidence:

- `npm install` exits 0.
- `npm run prisma:validate` exits 0.
- `npm run prisma:generate` exits 0.
- `npm run prisma:migrate:deploy` exits 0 against the intended database.
- `npm run preflight` exits 0 and reports `ok: true`.
- `npm run build` exits 0.
- `npm test` exits 0.
- The commit hash is recorded with the evidence.
- Runtime capture starts from a clean `git status --short`, unless explicitly marked as a non-passing dirty debug capture.
- `scripts/runtime-evidence-precheck.sh` has no required failures before capture starts.
- Generated evidence folders preserve `00-runtime-evidence-precheck.*` triage outputs.
- Existing evidence folders can refresh `00-runtime-evidence-precheck.*` and `RUNTIME-BLOCKERS.md` after blockers are fixed.
- Runtime precheck next-step output includes blocker refresh before runtime capture.
- Evidence audit fails if runtime precheck or `RUNTIME-BLOCKERS.md` still reports required blockers.
- Evidence audit summarizes precheck blockers without treating them as runtime proof.
- Runtime precheck and diagnostics can print action hints for clearing blockers.
- Generated evidence folders include `RUNTIME-BLOCKERS.md` as optional handoff context.
- Static contract audit catches package/schema/evidence-helper drift before runtime capture.
- Evidence audit prints next actions for required failures without promoting optional warnings into gate failures.
- Evidence audit can require M21 DB snapshots and duplicate-check output for pre-M42 and pre-M20 review.
- Post-pilot evidence audit can require M21 pilot metric query files for M46/M6 review.
- Static contract audit checks the MVP command surface and the absence of a standalone `/review` command.
- Static contract audit checks MVP planning defaults and automatic batch-size policy.
- Static contract audit checks sender unrecorded-outcome stop contracts.
- Evidence audit can require callback smoke evidence for pre-M42, pre-M20, and exposure-callback reviews.
- Pre-M42 and pre-M20 audits require exposure-once evidence before callback smoke review.
- M42 and M20 templates require named callback smoke artifacts and `exposure-callback` audit output.

Pass conditions:

- Preflight reports valid app wiring, valid Telegram token shape, PostgreSQL connectivity, required tables, required enums, model read paths, at least one finished migration, and zero unresolved migrations.
- Build and tests do not require a real Telegram send.
- Runtime secrets are not committed or pasted into public docs.

Current status:

- Not proven in this workspace. Node.js/npm are not on PATH.
- Runtime evidence capture now fails dirty worktrees before running runtime commands.
- Runtime evidence precheck fails in this workspace until Node.js/npm/`.env`, a reachable PostgreSQL 16 database, and a clean worktree are available.

## Gate B: User Command Loop

Required evidence:

- Telegram sandbox or mock command evidence for `/start`, `/help`, `/add`, `/remove`, `/list`, `/today`, `/settings`, `/pause`, and `/resume`.
- DB snapshots for `users`, `user_settings`, and `vocabulary_items`.

Pass conditions:

- `/start` creates or reuses one user and one settings row.
- `/add word - meaning` creates active vocabulary.
- Duplicate `/add` does not create another active row.
- `/remove word` archives active vocabulary without hard-deleting history.
- Re-adding an archived term restores it to active status and updates the meaning.
- `/list` shows active vocabulary only.
- `/settings` shows and updates N/day, allowed window, and max pings/day.
- `/today` shows target, exposed, reviewed, carryover, backlog, active vocabulary count, and notification status.
- `/pause` prevents later sends.
- `/resume` restores active notification status.

## Gate C: Planning

Required evidence:

- `npm run plan:once` output.
- DB snapshots for `exposure_batches`, `exposure_batch_items`, and `daily_learning_states`.
- Duplicate-batch SQL query output.

Pass conditions:

- Planner uses user timezone for `learningDate`.
- Planner reads active vocabulary only.
- Archived vocabulary is excluded from future planning.
- Daily target comes from user settings.
- Scheduled local times stay inside the allowed window.
- Planned batch count does not exceed `maxPingsPerDay`.
- Batch size stays within the MVP policy range.
- Re-running `plan:once` for the same user/date does not create duplicate idempotency keys.
- Daily state records target, carryover, and backlog counts.

Known limit:

- Settings or vocabulary changes do not rewrite already scheduled exposure batch snapshots.

## Gate D: Sending

Required evidence:

- `npm run send:once` output.
- Telegram sandbox message evidence.
- DB snapshots for sent `exposure_batches`, `exposure_events`, and updated `vocabulary_items`.
- Duplicate-send SQL query output.
- Failure-path evidence for blocked/rate-limited/network errors from tests or sandbox-safe mocks.

Pass conditions:

- Only due scheduled batches are claimed.
- Paused or blocked users are not sent messages.
- A batch is sent at most once even after repeated sender runs.
- Successful sends store `telegram_message_id`.
- Send failures store reason and retry metadata without creating duplicate sends.
- Post-send DB recording failures are surfaced as unrecorded outcomes, not `no_due_batch`.
- Evidence audit fails send evidence when `13-send-once.txt` reports an unrecorded outcome.
- `send:once` and `exposure:once` exit nonzero when sender output has unrecorded outcomes.
- Evidence audit fails exposure-once evidence when `38-exposure-once.txt` reports an unrecorded outcome.
- `daily_learning_states.exposed_count` increments only after successful send.
- Sent message content contains no more than 8 words.
- Exposure messages include read/open and review CTA callbacks.

## Gate E: Exposure Callbacks

Required evidence:

- Telegram callback smoke evidence for read-only and review CTA paths.
- DB snapshots for opened `exposure_events`.
- Stale/duplicate callback evidence from tests or sandbox logs.

Pass conditions:

- Read-only callback marks exposure events as opened.
- Repeated read-only callback does not overwrite existing opened timestamps in a harmful way.
- Read-only callback does not create a review session.
- Review CTA marks exposure events as opened before starting or resuming review.
- Review CTA does not start review if exposure-open recording fails.
- Repeated review CTA for the same sent batch does not create duplicate source review sessions.
- Wrong-user exposure callbacks are rejected or stale-handled.

## Gate F: Review

Required evidence:

- Telegram review callback smoke evidence from an exposure CTA.
- DB snapshots for `review_sessions`, `review_session_items`, and `review_answers`.
- Duplicate-answer SQL query output.

Pass conditions:

- Review starts only after explicit user action on the exposure CTA.
- Review session state is stored in PostgreSQL.
- Review item snapshots are ordered.
- Hint updates only the current active item.
- First interaction timestamp is set once.
- Each answer creates at most one `review_answers` row per session sequence.
- Duplicate answer taps do not double-increment reviewed count.
- Review answers do not show the next question or completion unless the session transition write succeeds.
- Review answer persistence and answer-driven advance/complete session transitions are one repository transaction.
- Service-level review code does not call separate answer-driven advance or complete repository methods.
- Review abandon callbacks do not show completion unless the abandoned status write succeeds.
- Response time is recorded only inside review answers.
- Wrong-user review callbacks are rejected.
- Completed, abandoned, expired, stale, or malformed callbacks are safe.
- Review answer persistence updates vocabulary review counters and daily reviewed count.

Current product note:

- There is no standalone `/review` command in the current MVP. Exposure CTA is the review entry point.

## Gate G: Carryover And Weak Priority

Required evidence:

- Planner test output or runtime evidence showing carryover/backlog counts.
- DB snapshots for weak `review_answers`.
- Next planning output after weak answers.

Pass conditions:

- Unplanned capacity becomes carryover candidates.
- Backlog is separated from same-day carryover pressure.
- Recent `unknown` answers rank before recent `unsure` answers.
- Weak review items rank before ordinary new or long-unexposed words.
- Duplicate weak signals for the same vocabulary item collapse to the latest signal.
- `/today` can be reconciled with `daily_learning_states`.

## Gate H: Pilot Readiness

Required evidence:

- Completed M18 smoke checklist.
- Completed M20 go/no-go decision record.
- M21 evidence folder or Obsidian note for the tested commit.
- Completed M42 operator matrix.
- Pilot data notice sent to the user before first real send.
- Operator stop procedure documented.
- M45 sender recovery note if sender risk was observed.

Pass conditions:

- All M20 go criteria are true.
- All M20 no-go criteria are false.
- M42 risk rating is not red.
- Operator can inspect runtime DB rows before the first send.
- Operator can stop sends and pause the pilot user within 10 minutes.
- Evidence storage location is local and secrets are redacted.

## Stop Conditions

Stop the pilot and pause the user if any item happens:

- A notification is sent outside the allowed window.
- More than `maxPingsPerDay` notifications are sent in one local date.
- The same exposure batch is delivered more than once.
- A review answer is recorded for the wrong Telegram user.
- A send occurs while the user is paused.
- `send:once` or `exposure:once` reports an unrecorded outcome.
- Duplicate answer taps create duplicate answers or double-count review.
- `/today` cannot be reconciled with DB state.
- Backlog exceeds twice the daily target for two consecutive active days.
- The pilot user reports pressure, annoyance, or unclear consent.

## Evidence Index

Use these documents as the authoritative collection flow:

- `docs/m23-local-runtime-bootstrap.md`: local runtime setup
- `scripts/preflight-diagnostics.sh`: prerequisite diagnostics only
- `scripts/static-contract-audit.sh`: static repository contract triage only
- `scripts/new-evidence-run.sh`: local evidence folder initializer
- generated `NEXT-STEPS.md`: local evidence-folder operator card
- generated `RUNTIME-BLOCKERS.md`: local runtime blocker handoff card
- `scripts/capture-runtime-evidence.sh`: repeatable runtime command capture
- `scripts/check-sender-state.sh`: read-only pre-send sender state diagnostic
- `scripts/audit-evidence-pack.sh`: read-only evidence folder audit
- `docs/m21-runtime-evidence-queries.md`: command and SQL evidence pack
- `docs/m36-runtime-evidence-capture.md`: capture wrapper instructions
- `docs/m37-evidence-pack-audit.md`: evidence audit instructions
- `docs/m38-mvp-readiness-snapshot.md`: current readiness snapshot
- `docs/m42-pre-m20-operator-decision-matrix.md`: pre-M20 human risk classification
- `docs/m44-operator-stop-drill.md`: stop procedure evidence
- `docs/m45-sender-recovery-note.md`: sender recovery decision evidence
- `docs/m46-pilot-daily-evidence.md`: 7-day pilot daily and final metrics evidence
- `docs/m47-evidence-audit-profiles.md`: named evidence audit profiles
- `docs/m48-audit-profile-discovery.md`: audit profile listing command
- `docs/m49-evidence-next-steps-card.md`: generated evidence-folder operator card
- `docs/m60-runtime-evidence-precheck.md`: runtime evidence precheck
- `docs/m61-evidence-precheck-capture.md`: precheck capture in evidence folders
- `docs/m62-precheck-audit-summary.md`: precheck summary in evidence audit
- `docs/m63-precheck-action-hints.md`: blocker action hints
- `docs/m64-runtime-blocker-card.md`: generated runtime blocker card
- `docs/m65-readiness-snapshot-refresh.md`: readiness snapshot refresh
- `docs/m66-static-contract-audit.md`: static repository contract audit
- `docs/m67-static-audit-runbook-surface.md`: static audit runbook placement
- `docs/m68-migration-static-guardrail.md`: initial migration static guardrail
- `docs/m69-static-audit-summary.md`: static audit summary in evidence audit
- `docs/m70-audit-next-actions.md`: next-action summary for required evidence audit failures
- `docs/m71-db-evidence-audit.md`: DB snapshot and duplicate-check evidence audit
- `docs/m72-post-pilot-metrics-audit.md`: post-pilot metric evidence audit
- `docs/m73-bot-command-surface-audit.md`: static MVP bot command surface audit
- `docs/m74-planner-policy-static-audit.md`: static planner/default settings policy audit
- `docs/m75-sender-safety-static-audit.md`: static sender unrecorded-outcome safety audit
- `docs/m76-review-callback-static-audit.md`: static exposure CTA and review callback safety audit
- `docs/m77-callback-smoke-audit.md`: callback smoke evidence audit
- `docs/m78-operator-callback-evidence-alignment.md`: operator callback evidence alignment
- `docs/m79-runtime-blocker-source-summary.md`: runtime blocker refresh and source summary
- `docs/m80-precheck-refresh-handoff-alignment.md`: precheck refresh handoff alignment
- `docs/m81-precheck-blocker-audit-gate.md`: precheck blocker audit gate
- `docs/m51-unrecorded-send-outcome.md`: sender unrecorded outcome handling
- `docs/m52-exposure-once-unrecorded-exit.md`: shared sender exit semantics for `send:once` and `exposure:once`
- `docs/m53-capture-manifest-on-failure.md`: runtime capture manifest preservation on failure
- `docs/m55-review-cta-opened-gate.md`: review CTA opened-state gate
- `docs/m18-mvp-smoke-checklist.md`: end-to-end smoke path
- `docs/m20-pilot-readiness-gate.md`: go/no-go gate
- `docs/m6-pilot-runbook.md`: 7-day pilot routine

## Current Completion Status

Implemented but not runtime-proven:

- User command loop
- Settings command
- Vocabulary archive/remove command
- Planning
- Sending
- Exposure callbacks
- Review callbacks
- Daily state counters
- Carryover and weak review priority
- Runtime diagnostics and CI workflow
- Evidence initializer, generated next-steps cards, runtime capture, sender diagnostics, audit profiles, profile discovery, and evidence audit helpers

Blocking evidence still missing:

- Real Node/npm runtime command output
- Prisma migration execution against a target database
- `npm run preflight` output with `ok: true`
- Build and unit test output for the tested commit
- Telegram sandbox smoke evidence
- M20 go/no-go decision
- 7-day pilot metrics
