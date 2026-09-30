# M25 Implementation Log

Status: in-progress

## 2026-06-12

Added CI runtime verification for the MVP.

## Goal

Run the core runtime gates in an environment that provides Node.js, npm, and PostgreSQL, even though the current local workspace cannot.

## Completed Work

- Added `.github/workflows/ci.yml`.
- CI uses Node.js 22 and PostgreSQL 16.
- CI runs `npm install`, Prisma validate/generate/migrate deploy, runtime preflight, TypeScript build, and unit tests.
- CI uses a dummy Telegram token with a valid token shape so preflight can verify configuration without contacting Telegram.

## Design Notes

- CI uses `npm install` because this repo does not yet have a `package-lock.json`.
- CI does not send Telegram messages and does not start bot polling.
- CI complements M21 evidence and M23 local bootstrap; it does not replace real Telegram sandbox smoke evidence.

## Not Yet Verified

The workflow has not run in this local workspace. It must run on GitHub Actions or another compatible CI runner.

## Pass Criteria

M25 is not fully verified until a CI run proves:

- PostgreSQL 16 service starts and becomes healthy.
- `npm install` succeeds.
- `npm run prisma:validate` succeeds.
- `npm run prisma:generate` succeeds.
- `npm run prisma:migrate:deploy` applies or confirms the committed initial migration.
- `npm run preflight` exits 0 and reports `ok: true`.
- `npm run build` succeeds.
- `npm test` succeeds.

## Next Work

1. Push the branch or open a PR to run CI.
2. Generate and commit `package-lock.json` from a real Node/npm runtime.
3. Switch CI install from `npm install` to `npm ci` after the lockfile exists.
4. Use CI output as supporting evidence before M18/M20 runtime smoke.
