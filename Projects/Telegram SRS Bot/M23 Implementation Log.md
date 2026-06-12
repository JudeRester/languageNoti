# M23 Implementation Log

Status: in-progress

## 2026-06-12

Added local runtime bootstrap assets for MVP verification.

## Goal

Make it easier to run M21 evidence commands, M18 smoke checks, and the M20 pilot readiness gate on a real machine.

## Completed Work

- Added `docker-compose.yml` with a local PostgreSQL 16 service.
- Added `db:up`, `db:down`, and `db:logs` package scripts.
- Added Node/npm engine expectations to `package.json`.
- Expanded `.env.example` with local database and sandbox token guidance.
- Added `scripts/load-env.ps1` so `.env` loading is explicit in PowerShell.
- Documented process-scoped PowerShell execution policy bypass for loading `.env`.
- Added `docs/m23-local-runtime-bootstrap.md`.
- Added a Docker Compose `psql` fallback note to the M21 evidence query pack.

## Design Notes

- Docker Compose covers PostgreSQL only. Node/npm still come from the host machine.
- The local database uses the same default `DATABASE_URL` already used by existing runbooks.
- Runtime commands expect `.env` to be loaded into the current shell before npm scripts run.
- The bootstrap path routes into `prisma:migrate:deploy`, `preflight`, build, tests, then M21/M18/M20 evidence.
- The Telegram token must still be created outside the repo.

## Not Yet Verified

The current workspace does not expose Node.js, npm, Docker, or PostgreSQL, so this bootstrap has not been executed here.

## Next Work

1. Run the bootstrap on a machine with Node.js, npm, and Docker.
2. Generate a package lockfile after `npm install`.
3. Run M21 evidence commands against the local Docker PostgreSQL database.
