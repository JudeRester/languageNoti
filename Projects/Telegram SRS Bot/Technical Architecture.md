# Technical Architecture

Status: active

이 문서는 **왜 이 스택인가**(선택 근거와 대안)를 다룬다. 코드가 어떻게 나뉘어 있는지는
[제품 아키텍처 (코드 구조)](../../docs/architecture.md), 현재 런타임 상태와 흐름도는
[System Flow and Architecture](../../docs/system-flow-and-architecture.md)를 본다.

## Recommended Stack

The MVP stack is:

- Runtime: Node.js 22+
- Language: TypeScript
- Bot framework: grammY
- Database: PostgreSQL 16
- ORM: Prisma
- Test runner: Vitest
- Dev/job runner: tsx
- Operator environment: Linux with Bash 5+
- Database runtime: PostgreSQL 16 through `DATABASE_URL`
- Local database convenience: Docker Compose is optional
- Scheduler trigger: a narrow fixed one-user pilot coordinator was accepted and verified under M33; general recurring scheduling remains unapproved. DB-backed due batch claiming stays the required core.

## Stack Decision Rationale

The stack was selected for a 1-person Telegram MVP where the riskiest parts are not UI complexity, but delivery correctness, state recovery, and pilot evidence.

### Node.js + TypeScript

Why:

- Telegram bot work is mostly async I/O: command handling, callbacks, DB calls, and scheduled jobs.
- TypeScript keeps the planner, review, carryover, and repository contracts explicit while the product shape is still changing.
- The same runtime can run the bot process, one-off jobs, diagnostics, and tests.

Tradeoff:

- It depends on a local Node/npm runtime. This is satisfied on the current host (Node v22.23.1, npm 12.0.2 verified 2026-09-28); a machine without Node/npm cannot run the build, tests, or jobs.
- Runtime evidence must be collected on a machine with Node/npm and a reachable PostgreSQL database.

### grammY

Why:

- It is a small Telegram-first framework with good TypeScript support.
- Command routing and inline callback handling map directly to the MVP flow.
- The project does not need a full web framework for v0.1.

Tradeoff:

- It does not remove the need for our own idempotency and state model.
- Callback/session safety must still be enforced in the service and DB layers.

### PostgreSQL

Why:

- The MVP needs unique constraints for duplicate prevention: users, vocabulary terms, daily states, batches, and review answers.
- Exposure sending must be claimable and recoverable across process crashes.
- Pilot readiness depends on queryable evidence: delivery counts, duplicate sends, carryover, review starts, answer completion, and failures.

Tradeoff:

- PostgreSQL is heavier than SQLite for a tiny prototype.
- The extra setup is justified because duplicate sends, retries, and date-bound learning state are core MVP risks.

### Prisma

Why:

- The schema is part of the product contract, not just storage plumbing.
- Migrations make the evolving state model reviewable.
- Prisma adapters keep the command/review/planner services testable behind repository interfaces.

Tradeoff:

- Prisma generation and migration checks require a working Node/npm runtime and database.
- Some atomic claim paths may still need careful transaction or raw SQL handling.

### Vitest

Why:

- Planner, sender idempotency, settings parsing, review callbacks, and carryover priority can be tested quickly without hitting Telegram.
- It fits the TypeScript runtime with little ceremony.

Tradeoff:

- Unit tests do not prove real Telegram delivery or live PostgreSQL migration behavior.
- Runtime smoke evidence remains required.

### PostgreSQL Runtime

Why:

- A host, remote, or optional Compose PostgreSQL 16 database uses the same `DATABASE_URL` contract.
- Host `psql` keeps runtime diagnostics and evidence collection independent of the database provider.
- Optional Compose remains a repeatable local convenience path.

Tradeoff:

- The operator must provide and identify the intended sandbox database.
- Docker availability does not determine readiness; successful migration, preflight, and evidence queries do.

## Alternatives Considered

### Python + python-telegram-bot

Rejected for now because the current repo already uses a TypeScript service/repository shape, and TypeScript gives tighter compile-time contracts around callback payloads, planner inputs, and repository outputs. Python remains viable if the project later becomes script-heavy or ML-heavy, but that is not the v0.1 risk.

### SQLite

Rejected for the MVP target because PostgreSQL constraints, date types, concurrent claim behavior, and pilot SQL evidence are central to the delivery loop. SQLite could be useful for an offline toy prototype, but it would weaken the evidence for duplicate-send prevention and production-like migration behavior.

### Web Framework First

Rejected for v0.1 because the first user experience is Telegram, not a dashboard. A web app can be added after the notification loop proves retention value.

### Hosted Scheduler First

Deferred because the scheduler is only a trigger. The correctness boundary is the database-backed claim/send/record path. Once that path is proven, the trigger can be node-cron, a worker process, GitHub Actions, a VPS cron, or a hosted job runner.

### AI-First Content Generation

Deferred because v0.1 needs to prove the notification learning loop before paying the cost and quality risk of generated content. AI can return later for weak-word examples, distractor generation, and content QA.

## Operating Principles

- Telegram sends are side effects; the database owns idempotency and recovery state.
- `scheduled_for` is stored as UTC timestamp; `learning_date` is the user's local calendar date.
- Review response time is measured only inside explicit Review sessions.
- Exposure callbacks are scoped to the Telegram user who owns the batch.
- Review session state is stored in PostgreSQL, not memory.
- The scheduler must not be trusted to prevent duplicate sends by itself.

## Delivery Model

1. Planner creates `exposure_batches` and ordered `exposure_batch_items`.
2. The sender runner repeatedly claims the next due batch up to an explicit per-run cap; each claim uses an atomic status transition.
3. For every claimed batch, the sender calls Telegram.
4. On success, the batch is marked `sent`, `telegram_message_id` is stored, and exposure events are recorded.
5. On failure, the batch records `attempt_count` and `last_error`.
6. Review starts only from an exposure CTA and writes `review_sessions`, `review_session_items`, and `review_answers`.

The current `send:once` job uses a cap of 10, so operators must inspect the due-batch count before invoking it. The command name does not guarantee one Telegram message.

## Required Verification

Before calling the MVP runtime-ready, collect evidence for:

- `npm run preflight`
- Prisma validate/generate/migrate against a real PostgreSQL database
- TypeScript build
- Vitest test suite
- Telegram sandbox command smoke
- Telegram exposure send smoke
- Exposure CTA and Review callback smoke
- Duplicate-send count of zero for the same batch
