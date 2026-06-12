# M23 Local Runtime Bootstrap

Status: draft

## Goal

Provide a reproducible local runtime path for executing M21 evidence commands, M18 smoke checks, and the M20 pilot readiness gate.

This document is for a real machine with Node.js, npm, Docker, and network access. The current workspace does not expose those tools.

## Quick Diagnostics

Before running any npm command, run the dependency-free PowerShell diagnostic:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\preflight-diagnostics.ps1
```

Optional JSON output:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\preflight-diagnostics.ps1 -Json
```

This is a blocker triage tool only. It does not replace `npm run preflight`, migrations, build, tests, or Telegram sandbox smoke evidence.

When you are ready to collect runtime evidence, create a local evidence run folder:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\new-evidence-run.ps1
```

The generated folder is under `evidence/`, which is intentionally ignored by git.

## Required Tools

- Node.js 22 or newer
- npm 10 or newer
- Docker with Docker Compose
- Telegram sandbox bot token

Check versions:

```powershell
node --version
npm --version
docker --version
docker compose version
```

The diagnostic script checks these versions, `.env` presence, token shape without printing the token, local PostgreSQL port reachability when possible, and required repo files.

## Environment

Create `.env` from `.env.example`:

```powershell
Copy-Item .env.example .env
```

Edit `.env`:

- Keep `APP_ENV=development`.
- Keep `DATABASE_URL` pointing to local Docker PostgreSQL unless you intentionally use another database.
- Replace `TELEGRAM_BOT_TOKEN=replace-me` with a sandbox bot token.
- Never commit `.env`.

Load `.env` into the current PowerShell session before running npm commands:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
. .\scripts\load-env.ps1 .env
```

Confirm only presence, not secret values:

```powershell
if (!$env:DATABASE_URL) { throw "DATABASE_URL missing" }
if (!$env:TELEGRAM_BOT_TOKEN) { throw "TELEGRAM_BOT_TOKEN missing" }
```

## Start PostgreSQL

```powershell
npm run db:up
npm run db:logs
```

Expected evidence:

- Docker starts `language-noti-postgres`.
- PostgreSQL healthcheck becomes healthy.
- Port `5432` is available locally.

Stop logs with `Ctrl+C`. The database keeps running.

## Install And Prepare

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
. .\scripts\load-env.ps1 .env
npm install
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate:deploy
npm run preflight
npm run build
npm test
```

Expected evidence:

- `prisma:migrate:deploy` applies the committed migration.
- `preflight` prints JSON with `"ok": true`.
- Build succeeds.
- Tests pass.

## Collect Evidence

Use [docs/m21-runtime-evidence-queries.md](./m21-runtime-evidence-queries.md) after this bootstrap passes.

For the repeatable runtime command output, you may use [M36 Runtime Evidence Capture](./m36-runtime-evidence-capture.md):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath "$evidence"
```

Minimum evidence files:

- `01-npm-install.txt`
- `02-prisma-validate.txt`
- `03-prisma-generate.txt`
- `04-prisma-migrate-deploy.txt`
- `05-preflight.txt`
- `06-build.txt`
- `07-test.txt`
- `runtime-capture-manifest.json`

## Run Bot Smoke

Start the bot:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
. .\scripts\load-env.ps1 .env
npm run dev
```

In Telegram sandbox chat:

```text
/start
/add inevitable - impossible to avoid
/add subtle - not obvious
/add maintain - keep going
/remove subtle
/list
/add subtle - not obvious
/settings
/settings n 12
/settings window 09:00 21:00
/settings pings 2
/today
/pause
/resume
```

Run the settings commands before `plan:once`. Settings changes affect the next planning run and do not rewrite already scheduled batches.

Then continue with M18:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
. .\scripts\load-env.ps1 .env
npm run plan:once
.\scripts\check-sender-state.ps1
npm run send:once
```

If host `psql` is not installed, run the sender state diagnostic through Docker Compose:

```powershell
.\scripts\check-sender-state.ps1 -UseDockerCompose
```

## Reset Local Database

Only use this for local sandbox data:

```powershell
npm run db:down
npm run db:up
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
. .\scripts\load-env.ps1 .env
npm run prisma:migrate:deploy
npm run preflight
```

`db:down` keeps the named Docker volume unless Docker Compose is run with `-v`. Preserve pilot evidence before deleting volumes.

## Known Limits

- This bootstrap does not create a Telegram bot token.
- This bootstrap does not run recurring scheduling.
- This bootstrap does not prove production deployment readiness.
- A successful preflight does not replace the M18 smoke checklist or M20 go/no-go decision.
