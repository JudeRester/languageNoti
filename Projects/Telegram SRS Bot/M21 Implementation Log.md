# M21 Implementation Log

Status: in-progress

## 2026-06-12

Added a runtime evidence kit for MVP verification.

## Goal

Make M18 smoke verification and M20 pilot readiness evidence collectable with committed migrations, deterministic preflight scripts, copy-ready commands, and SQL queries.

## Completed Work

- Added `docs/m21-runtime-evidence-queries.md`.
- Added the initial Prisma migration SQL for the current PostgreSQL schema.
- Added `prisma:validate` and `prisma:migrate:deploy` package scripts.
- Defined an evidence folder convention tied to the current commit hash.
- Added runtime gate command capture for install, Prisma validate/generate/migrate deploy, build, and tests.
- Added command-output capture for bot dev run, `plan:once`, `send:once`, and `exposure:once`.
- Added `psql` snapshots for users, settings, vocabulary, daily state, exposure batches, exposure events, review sessions, and review answers.
- Added checks for duplicate planning, duplicate Telegram message ids, allowed-window violations, max-pings violations, and duplicate review answers.
- Added pilot metric queries for active days, delivery reliability, review completion, and backlog trend.
- Added `evidence/` to `.gitignore` so runtime pilot artifacts are not committed by accident.

## Design Notes

- The evidence kit is still partly documentation-first because the current workspace cannot run Node/npm.
- Runtime output may include Telegram ids, message ids, DB URLs, or pilot data, so evidence remains local-only.
- M21 does not replace automated tests; it defines operator evidence for the real sandbox run.

## Not Yet Verified

The local workspace still does not expose `node`, `npm`, `psql`, or a running PostgreSQL database, so the migration and query pack have not been executed here.

## Next Work

1. Run the M21 commands in a real runtime.
2. Attach M21 evidence outputs to the M18 smoke checklist.
3. Use M20 to make the pilot go/no-go decision.
