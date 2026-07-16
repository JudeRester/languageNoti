# M23 Local Runtime Bootstrap

Status: current — Linux/Bash

## Goal

Prepare a reproducible Linux runtime for M21 evidence, M18 smoke checks, and the M20 pilot gate.

The canonical requirements are defined in [Linux Runtime Standard](./linux-runtime-standard.md).

## Required Tools

- Bash 5+
- Node.js 22+
- npm 10+
- PostgreSQL 16 reachable through `DATABASE_URL`
- PostgreSQL 16 client (`psql`)
- `jq`, Git, and network access
- Telegram sandbox bot token

Docker is optional. It is only a convenience provider for local PostgreSQL.

## Diagnose

```bash
./scripts/preflight-diagnostics.sh
./scripts/preflight-diagnostics.sh --json
./scripts/static-contract-audit.sh
```

These checks are triage only; they do not replace migrations, build, tests, or Telegram smoke.

## Prepare Environment

```bash
cp .env.example .env
${EDITOR:-vi} .env
source ./scripts/load-env.sh .env

: "${DATABASE_URL:?DATABASE_URL missing}"
: "${TELEGRAM_BOT_TOKEN:?TELEGRAM_BOT_TOKEN missing}"
```

Use a sandbox database and token. Never commit `.env`.

## Provide PostgreSQL

For an existing host or remote PostgreSQL 16 database:

```bash
pg_isready -d "$PSQL_DATABASE_URL"
psql "$PSQL_DATABASE_URL" -XAtqc 'select version();'
```

Optional local Docker path:

```bash
npm run db:up
npm run db:logs
```

Docker users still access the published database through `DATABASE_URL` and host `psql`.

## Install and Verify

```bash
source ./scripts/load-env.sh .env
npm install
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate:deploy
npm run preflight
npm run build
npm test
```

For final reproducible evidence, commit `package-lock.json` and use `npm ci`.

## Create and Capture Evidence

```bash
./scripts/new-evidence-run.sh --name runtime
evidence="evidence/mvp-YYYYMMDD-HHMMSS-runtime"

./scripts/update-runtime-blockers.sh --evidence-path "$evidence"
./scripts/capture-runtime-evidence.sh --evidence-path "$evidence" --redact
```

Minimum runtime files are `01` through `07` plus `runtime-capture-manifest.json`.

## Run Bot Smoke

In another Bash terminal:

```bash
source ./scripts/load-env.sh .env
npm run dev
```

Run the M18 command sequence in Telegram. Before any send:

```bash
npm run plan:once
./scripts/check-sender-state.sh --fail-on-risk
npm run send:once
```

Prefer the manifest-backed `capture-runtime-evidence.sh --include-send` command for gate evidence.

## Optional Docker Lifecycle

```bash
npm run db:down
npm run db:up
```

These commands apply only when Docker Compose was selected. They are not part of the host/remote PostgreSQL path.

## Limits

This bootstrap does not create a Telegram token, enable recurring scheduling, or prove production readiness.
