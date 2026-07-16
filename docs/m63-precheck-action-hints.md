# M63 Precheck Action Hints

Status: draft

## Purpose

Turn runtime precheck failures into concrete operator next actions.

The current workspace cannot collect passing runtime evidence because Node.js, npm, `.env`, a reachable PostgreSQL database, and `TELEGRAM_BOT_TOKEN` are missing. Docker is optional. M63 keeps the runtime no-go status but makes the remediation path clearer.

## Behavior

`scripts/preflight-diagnostics.sh` now adds an `action` field to each check.

`scripts/runtime-evidence-precheck.sh` preserves those actions and prints `Next:` lines for failing or warning checks.

Examples:

- install Node.js 22+
- select a reachable PostgreSQL 16 database; Docker Compose remains optional
- create `.env` from `.env.example`
- set `DATABASE_URL` for the local sandbox PostgreSQL database
- set `TELEGRAM_BOT_TOKEN` to a sandbox bot token

## Boundary

Action hints are not runtime evidence.

They only help an operator clear blockers before running M36 runtime capture, M37 audit, M18 smoke, M42 matrix, M20 decision, and pilot evidence.
