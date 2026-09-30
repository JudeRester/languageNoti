# M63 Implementation Log

Status: draft

## Goal

Make runtime precheck failures more actionable for the operator who will collect MVP evidence on a real machine.

## Changes

- `scripts/preflight-diagnostics.ps1` now includes an `action` field on checks.
- Missing or outdated Node/npm, Docker, optional psql, `.env`, `DATABASE_URL`, `TELEGRAM_BOT_TOKEN`, and DB reachability checks now include remediation hints.
- `scripts/runtime-evidence-precheck.ps1` preserves diagnostic actions and prints `Next:` lines for failing or warning checks.
- Added `docs/m63-precheck-action-hints.md`.

## Verification

- PowerShell parser checks pass.
- `preflight-diagnostics.ps1` text output prints `Next:` hints for missing runtime prerequisites.
- `runtime-evidence-precheck.ps1` text and JSON output preserve action hints.

## Boundary

M63 does not install runtime dependencies and does not make runtime evidence pass.
