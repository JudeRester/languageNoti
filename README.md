# Telegram SRS Bot

Status: MVP implementation is present, but runtime and pilot evidence are still missing.

This project is a Telegram-based SRS word-learning bot. The v0.1 loop is:

```text
Exposure -> optional Review -> records -> carryover/backlog -> next exposure plan
```

Review is explicit and optional. Response time is measured only after the user starts Review.

## Current Go/No-Go

- Do not start the 1-user pilot yet.
- Do not enable recurring scheduling yet.
- Use manual `plan:once` and `send:once` until the runtime, Telegram, M20, and M33 gates pass.

The next real-world path is:

```text
M23 -> M36 -> M18 -> M37 -> M42 -> M20 -> M46 -> M6
```

Use [NEXT-RUNTIME-STEPS.md](./NEXT-RUNTIME-STEPS.md) for the copy-ready command path.

## Runtime Standard

Linux is the canonical development and operator environment. Commands and evidence tooling target Bash, not PowerShell.

Required:

- Linux, validated on Ubuntu 24.04 LTS
- Bash 5+
- Node.js 22+
- npm 10+
- PostgreSQL 16 reachable through `DATABASE_URL`
- PostgreSQL 16 client (`psql`) on `PATH`
- `jq` 1.6+
- Git
- network access
- Telegram sandbox bot token

Docker is optional. It may provide a local PostgreSQL instance through `docker-compose.yml`, but the application and evidence scripts only require a reachable PostgreSQL database and host `psql`.

See [Linux Runtime Standard](./docs/linux-runtime-standard.md) for the decision and current environment evaluation.
See [PostgreSQL Account Setup](./docs/postgresql-account-setup.md) before filling `DATABASE_URL`.

## Quick Start

```bash
cp .env.example .env
${EDITOR:-vi} .env
source ./scripts/load-env.sh .env

./scripts/preflight-diagnostics.sh
./scripts/static-contract-audit.sh
./scripts/runtime-evidence-precheck.sh
```

Provide PostgreSQL using either an existing host/remote PostgreSQL 16 database or optional Docker Compose:

```bash
# Existing host or remote PostgreSQL
pg_isready -d "$PSQL_DATABASE_URL"
psql "$PSQL_DATABASE_URL" -XAtqc 'select version();'

# Optional local Docker path
npm run db:up
```

Then run the application gates:

```bash
# Use npm ci after package-lock.json is committed; otherwise npm install.
npm install
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate:deploy
npm run preflight
npm run build
npm test
```

## Common Runtime Commands

```bash
./scripts/new-evidence-run.sh --name runtime
evidence="evidence/mvp-YYYYMMDD-HHMMSS-runtime"

./scripts/update-runtime-blockers.sh --evidence-path "$evidence"
./scripts/capture-runtime-evidence.sh --evidence-path "$evidence" --redact
./scripts/audit-evidence-pack.sh --list-profiles
./scripts/audit-evidence-pack.sh --evidence-path "$evidence" --profile pre-m20
```

## Implemented Surface

- `/start`, `/help`, `/add`, `/remove`, `/archive`, `/list`, `/today`, `/settings`, `/pause`, `/resume`
- user, settings, and vocabulary persistence
- daily exposure planning and persisted batches
- send-once path with DB claim and lock-owner guards
- exposure-read and Review CTA callbacks
- persisted Review sessions and answers
- daily counters, carryover/backlog, and weak-review priority
- runtime preflight, sender-state diagnostics, evidence capture, and audit profiles

The application process starts Telegram polling only. Recurring planner/sender scheduling remains intentionally disconnected until readiness gates pass.

## Safety Rules

- Never commit `.env` or `evidence/`.
- Capture passing evidence only from a clean worktree.
- Stop before Telegram send if preflight, migrations, build, tests, sender diagnostics, or evidence audit fails.
- Stop after any `sent_unrecorded` or `failed_unrecorded` outcome.
- Send the pilot data notice before M20 can pass.
- Keep recurring scheduling off until M33 is accepted with runtime evidence.

## Main References

- [Next Runtime Steps](./NEXT-RUNTIME-STEPS.md)
- [Linux Runtime Standard](./docs/linux-runtime-standard.md)
- [PostgreSQL Account Setup](./docs/postgresql-account-setup.md)
- [MVP Readiness Snapshot](./docs/m38-mvp-readiness-snapshot.md)
- [MVP Smoke Checklist](./docs/m18-mvp-smoke-checklist.md)
- [Pilot Readiness Gate](./docs/m20-pilot-readiness-gate.md)
- [Runtime Evidence Queries](./docs/m21-runtime-evidence-queries.md)
- [Evidence Audit](./docs/m37-evidence-pack-audit.md)
- [Scheduler Readiness](./docs/m33-scheduler-readiness-decision.md)

## Stack

- Node.js 22+
- TypeScript
- grammY
- PostgreSQL 16
- Prisma
- Vitest
- tsx

The stack prioritizes delivery correctness, state recovery, and duplicate-send prevention over UI breadth.
