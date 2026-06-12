# Telegram SRS Bot

Status: MVP implementation is present, but runtime and pilot evidence are still missing.

This project is a Telegram-based SRS word learning bot. The v0.1 goal is a reliable exposure loop:

```text
Exposure -> optional Review -> records -> carryover/backlog -> next exposure plan
```

The project is optimized for notification-triggered reading exposure first. Review sessions are explicit and optional; response time is measured only inside Review.

## Start Here

- Current runtime checklist: [NEXT-RUNTIME-STEPS.md](./NEXT-RUNTIME-STEPS.md)
- MVP readiness snapshot: [docs/m38-mvp-readiness-snapshot.md](./docs/m38-mvp-readiness-snapshot.md)
- Pre-M20 decision matrix: [docs/m42-pre-m20-operator-decision-matrix.md](./docs/m42-pre-m20-operator-decision-matrix.md)
- Evidence next-steps card: [docs/m49-evidence-next-steps-card.md](./docs/m49-evidence-next-steps-card.md)
- Product overview: [Projects/Telegram SRS Bot/Overview.md](./Projects/Telegram%20SRS%20Bot/Overview.md)
- Stack rationale: [Projects/Telegram SRS Bot/Technical Architecture.md](./Projects/Telegram%20SRS%20Bot/Technical%20Architecture.md)
- Verification gates: [Projects/Telegram SRS Bot/Verification Gates.md](./Projects/Telegram%20SRS%20Bot/Verification%20Gates.md)
- Verification refresh: [docs/m50-verification-gates-refresh.md](./docs/m50-verification-gates-refresh.md)
- Unrecorded send outcomes: [docs/m51-unrecorded-send-outcome.md](./docs/m51-unrecorded-send-outcome.md)
- Exposure once unrecorded exit: [docs/m52-exposure-once-unrecorded-exit.md](./docs/m52-exposure-once-unrecorded-exit.md)
- Capture manifest on failure: [docs/m53-capture-manifest-on-failure.md](./docs/m53-capture-manifest-on-failure.md)
- Unrecorded stop rule sync: [docs/m54-unrecorded-stop-rule-sync.md](./docs/m54-unrecorded-stop-rule-sync.md)
- Review CTA opened gate: [docs/m55-review-cta-opened-gate.md](./docs/m55-review-cta-opened-gate.md)
- Review transition guard: [docs/m56-review-transition-guard.md](./docs/m56-review-transition-guard.md)
- Review answer atomic transition: [docs/m57-review-answer-atomic-transition.md](./docs/m57-review-answer-atomic-transition.md)
- Review repository contract trim: [docs/m58-review-repository-contract-trim.md](./docs/m58-review-repository-contract-trim.md)
- Runtime capture clean worktree: [docs/m59-runtime-capture-clean-worktree.md](./docs/m59-runtime-capture-clean-worktree.md)
- Runtime evidence precheck: [docs/m60-runtime-evidence-precheck.md](./docs/m60-runtime-evidence-precheck.md)
- Evidence precheck capture: [docs/m61-evidence-precheck-capture.md](./docs/m61-evidence-precheck-capture.md)
- Precheck audit summary: [docs/m62-precheck-audit-summary.md](./docs/m62-precheck-audit-summary.md)
- Precheck action hints: [docs/m63-precheck-action-hints.md](./docs/m63-precheck-action-hints.md)
- Runtime blocker card: [docs/m64-runtime-blocker-card.md](./docs/m64-runtime-blocker-card.md)
- Readiness snapshot refresh: [docs/m65-readiness-snapshot-refresh.md](./docs/m65-readiness-snapshot-refresh.md)
- Static contract audit: [docs/m66-static-contract-audit.md](./docs/m66-static-contract-audit.md)
- Static audit runbook surface: [docs/m67-static-audit-runbook-surface.md](./docs/m67-static-audit-runbook-surface.md)
- Migration static guardrail: [docs/m68-migration-static-guardrail.md](./docs/m68-migration-static-guardrail.md)
- Static audit summary: [docs/m69-static-audit-summary.md](./docs/m69-static-audit-summary.md)
- Audit next actions: [docs/m70-audit-next-actions.md](./docs/m70-audit-next-actions.md)
- DB evidence audit: [docs/m71-db-evidence-audit.md](./docs/m71-db-evidence-audit.md)
- Post-pilot metrics audit: [docs/m72-post-pilot-metrics-audit.md](./docs/m72-post-pilot-metrics-audit.md)
- Bot command surface audit: [docs/m73-bot-command-surface-audit.md](./docs/m73-bot-command-surface-audit.md)
- Planner policy static audit: [docs/m74-planner-policy-static-audit.md](./docs/m74-planner-policy-static-audit.md)
- Sender safety static audit: [docs/m75-sender-safety-static-audit.md](./docs/m75-sender-safety-static-audit.md)
- Review callback static audit: [docs/m76-review-callback-static-audit.md](./docs/m76-review-callback-static-audit.md)
- Callback smoke audit: [docs/m77-callback-smoke-audit.md](./docs/m77-callback-smoke-audit.md)
- Operator callback evidence alignment: [docs/m78-operator-callback-evidence-alignment.md](./docs/m78-operator-callback-evidence-alignment.md)
- Runtime blocker source summary: [docs/m79-runtime-blocker-source-summary.md](./docs/m79-runtime-blocker-source-summary.md)
- Precheck refresh handoff alignment: [docs/m80-precheck-refresh-handoff-alignment.md](./docs/m80-precheck-refresh-handoff-alignment.md)
- Precheck blocker audit gate: [docs/m81-precheck-blocker-audit-gate.md](./docs/m81-precheck-blocker-audit-gate.md)
- Exposure once manifest audit: [docs/m82-exposure-once-manifest-audit.md](./docs/m82-exposure-once-manifest-audit.md)
- Manifest next actions: [docs/m83-manifest-next-actions.md](./docs/m83-manifest-next-actions.md)
- Manual command manifest alignment: [docs/m84-manual-command-manifest-alignment.md](./docs/m84-manual-command-manifest-alignment.md)
- Runtime manifest provenance: [docs/m85-runtime-manifest-provenance.md](./docs/m85-runtime-manifest-provenance.md)
- Manifest provenance next actions: [docs/m86-manifest-provenance-next-actions.md](./docs/m86-manifest-provenance-next-actions.md)

Some older Obsidian notes may render poorly in non-UTF-8 terminals. For execution, prefer the current root README, `NEXT-RUNTIME-STEPS.md`, and `docs/` runbooks.

## Current Go/No-Go

Do not start the 1-user pilot yet.

Do not enable recurring scheduling yet.

The next real-world action is:

```text
M23 -> M36 -> M18 -> M37 -> M42 -> M20 -> M46 -> M6
```

Use [NEXT-RUNTIME-STEPS.md](./NEXT-RUNTIME-STEPS.md) for the copy-ready command path.

## Required Local Runtime

The current Codex workspace may not expose these tools. A real runtime machine needs:

- Node.js 22+
- npm 10+
- Docker with Docker Compose
- network access
- Telegram sandbox bot token
- local PostgreSQL database, preferably through Docker Compose

## Common Commands

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\runtime-evidence-precheck.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\preflight-diagnostics.ps1
npm run db:up
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\new-evidence-run.ps1 -Name runtime
# then follow evidence\mvp-YYYYMMDD-HHMMSS-runtime\NEXT-STEPS.md
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\update-runtime-blockers.ps1 -EvidencePath $evidence
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath $evidence -Redact
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -ListProfiles
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile pre-m20
```

These commands are evidence only when they run against the intended commit, database, and sandbox Telegram bot.

## Safety Rules

- Never commit `.env`.
- Never commit `evidence/`.
- Keep `git status --short` clean before collecting runtime evidence.
- Stop before any Telegram send if preflight, build, tests, migrations, sender diagnostics, or M37 audit fail.
- Stop before any further Telegram send if `send:once` or `exposure:once` reports an unrecorded outcome.
- Send a data notice to the pilot user before treating M20 as passed.
- Keep recurring scheduling off until M33 scheduler readiness is accepted with evidence.

## Stack

- Node.js 22+
- TypeScript
- grammY
- PostgreSQL 16
- Prisma
- Vitest
- tsx
- Docker Compose PostgreSQL for local runtime

The stack is selected for delivery correctness, state recovery, duplicate-send prevention, and pilot evidence rather than UI breadth.
