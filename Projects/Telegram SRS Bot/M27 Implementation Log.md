# M27 Implementation Log

Status: implemented, diagnostic only

## 2026-06-12

Added a local runtime diagnostics entry point for MVP verification.

## Goal

Reduce the repeated runtime blocker by giving the user a dependency-free way to answer:

- Can this machine run M23/M21/M18 verification now?
- If not, exactly which prerequisite is missing?

## Completed Work

- Added `scripts/preflight-diagnostics.ps1`.
- The script runs without Node.js, npm, Docker, or psql installed.
- It checks PowerShell version, Node.js, npm, Docker, Docker Compose, optional psql, `.env` presence, `DATABASE_URL` presence, local DB port reachability when a URL exists, Telegram token shape without printing secrets, Docker Compose file presence, initial Prisma migration presence, and package lockfile presence.
- It supports human-readable output and `-Json` output.
- It exits nonzero when required blockers remain.
- Updated M23 bootstrap and M21 evidence docs to route users through diagnostics before runtime commands.

## Design Notes

- This is not the real runtime preflight.
- `npm run preflight` remains the authoritative no-send app/runtime gate.
- The diagnostic intentionally does not duplicate Prisma schema, table, enum, migration, or model checks from `src/jobs/preflight.ts`.
- Host `psql` and `package-lock.json` are warnings, not hard blockers, because M21 documents a Docker Compose psql fallback and the lockfile still requires a real npm install.
- The diagnostic does not print `DATABASE_URL` or `TELEGRAM_BOT_TOKEN`.

## Local Result In This Workspace

The script runs, but this workspace is not ready for runtime verification:

- Node.js is not on PATH.
- npm is not on PATH.
- Docker is not on PATH.
- `.env` is missing.

Using `.env.example` confirms placeholder token detection and avoids printing secret values.

## Next Work

1. Run this diagnostic on the actual pilot machine.
2. Install missing required tools until diagnostics pass.
3. Run M23 bootstrap, then M21 evidence commands.
4. Treat CI as supporting evidence only; Telegram sandbox smoke remains manual.
