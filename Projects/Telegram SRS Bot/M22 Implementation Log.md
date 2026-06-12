# M22 Implementation Log

Status: in-progress

## 2026-06-12

Added a runtime preflight command for MVP verification.

## Goal

Make the first runtime gate executable without sending Telegram messages.

## Completed Work

- Added `src/jobs/preflight.ts`.
- Added `npm run preflight`.
- The preflight command loads required env vars, rejects placeholder or malformed Telegram bot tokens, connects to PostgreSQL, checks required public tables, checks required Prisma enums, checks Prisma model read paths, and checks that `_prisma_migrations` has at least one finished migration and no unresolved migration.
- The command prints JSON evidence with `ok`, `checkedAt`, `appEnv`, env presence/shape booleans, token warnings, app creation status, migration table status, migration counts, missing tables, missing enums, and failed model checks.
- Startup, app wiring, and DB failures are reported as JSON with a nonzero exit code.
- The command exits nonzero when schema or migration evidence is missing.

## Design Notes

- Preflight creates the grammY bot object through app composition, but it does not start polling and does not call Telegram APIs.
- Preflight intentionally checks schema shape through PostgreSQL metadata rather than mutating data.
- Preflight creates the app composition but never starts polling, planning, sending, or Telegram API calls.
- It is meant to run after `npm run prisma:migrate:deploy` and before bot/dev/send commands.

## Not Yet Verified

The local workspace still does not expose `node`, `npm`, `psql`, or a running PostgreSQL database, so preflight has not been executed here.

## Next Work

1. Run `npm run preflight` after migration deploy in a real runtime.
2. Attach preflight JSON output to the M21 evidence folder.
3. Use preflight success as a required M20 go criterion.
