# Linux Runtime Standard

Status: active
Last evaluated: 2026-08-26


## Decision

Linux is the canonical development, CI, runtime-verification, and operator environment for this project.

- Shell: Bash 5+
- Reference distribution: Ubuntu 24.04 LTS
- Operator scripts: `scripts/*.sh`
- Path style: POSIX paths
- Environment loading: `source ./scripts/load-env.sh .env`
- Database access: `DATABASE_URL` and host `psql`

The env loader also exports `PSQL_DATABASE_URL`, which removes Prisma-only query parameters such as `schema=public`. Prisma commands use `DATABASE_URL`; `psql` and `pg_isready` commands use `PSQL_DATABASE_URL`.

Database role creation and credential rules are defined in [PostgreSQL Account Setup](./postgresql-account-setup.md).

Legacy Windows scripts remain only as historical, unsupported artifacts. New runbooks and verification evidence must use the Bash path.

## Required Runtime

- Bash 5+
- Node.js 22+
- npm 10+
- PostgreSQL 16 server reachable through `DATABASE_URL`
- PostgreSQL 16 client (`psql`)
- `jq` 1.6+
- Git
- network access
- Telegram sandbox bot token

`curl` and `pg_isready` are recommended diagnostics but are not application dependencies.

## Docker Decision

Docker is optional, not mandatory.

Evidence:

- application code reads only `DATABASE_URL`
- Prisma reads only `DATABASE_URL`
- sender diagnostics can use host `psql`
- CI uses a PostgreSQL service, but that does not impose Docker on developers or operators
- `docker-compose.yml` and `npm run db:up` are convenience paths for a local PostgreSQL instance

Any PostgreSQL 16 deployment is acceptable when:

- it is the intended sandbox database
- it is reachable through `DATABASE_URL`
- migrations can be deployed
- `npm run preflight` reports `"ok": true`
- host `psql` can collect sender and M21 evidence

## Current Workspace Evaluation

The current workspace is Ubuntu 24.04 LTS and provides:

- Bash 5.2
- Node.js 22.23.1 through NVM
- npm 10.9.8
- PostgreSQL client 16.14 (`psql`, `pg_isready`)
- `jq` 1.7
- Git 2.43
- `curl` 8.5
- PostgreSQL 16.14 accepting connections on `localhost:5432`
- application role `language_noti_app` and database `language_noti`
- a protected runtime `.env`
- installed npm dependencies and a lockfile
- one applied Prisma migration with no unresolved migrations
- passing Prisma validation, application preflight, and static contract audit

Currently absent but optional:

- Docker/Podman
- PowerShell

Docker/Podman and PowerShell are not blockers. TypeScript build and all 184 tests pass. Telegram command/callback polling is currently disabled after requested pilot-data deletion; a fail-closed recurring coordinator is accepted only for the fixed 2026-08-27 one-user pilot.

Node.js 22 automatic network-family selection is disabled in `createApp`. On the validated host, direct IPv4 Telegram TLS succeeds while Node's dual-stack autoselection times out against the unreachable IPv6 route. This setting applies to bot polling and sender jobs without requiring `NODE_OPTIONS`.

## Canonical Commands

```bash
./scripts/preflight-diagnostics.sh
./scripts/static-contract-audit.sh
./scripts/runtime-evidence-precheck.sh
./scripts/new-evidence-run.sh --name runtime
./scripts/update-runtime-blockers.sh --evidence-path "$evidence"
./scripts/capture-runtime-evidence.sh --evidence-path "$evidence" --redact
./scripts/check-sender-state.sh --fail-on-risk
./scripts/audit-evidence-pack.sh --evidence-path "$evidence" --profile pre-m20
```

## Compatibility Boundary

Historical implementation logs may mention Windows commands because they document the earlier workflow. They are not the active operator path. Current execution instructions are limited to:

- root `README.md`
- `NEXT-RUNTIME-STEPS.md`
- this document
- active `docs/` runbooks updated to `scripts/*.sh`
