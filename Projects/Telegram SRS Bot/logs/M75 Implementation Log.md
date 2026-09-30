# M75 Implementation Log

## Goal

Guard sender unrecorded-outcome safety contracts against static drift before runtime evidence collection.

## Changes

- Added sender safety file checks to `scripts/static-contract-audit.ps1`.
- Static audit now verifies:
  - `sent_unrecorded` and `failed_unrecorded` outcome types
  - sender branches for sent/failed unrecorded outcomes
  - `failed_unrecorded` keeps original failure reason and DB recording error context
  - sender runner exposes, initializes, increments, and stops on `unrecordedCount`
  - shared `shouldFailForSenderRun` helper fails `unrecordedCount > 0`
  - `send:once` and `exposure:once` use the shared helper and set `process.exitCode = 1`
  - `exposure:once` runs planning before sending
- Added `docs/m75-sender-safety-static-audit.md`.
- Updated README, Verification Gates, M38, M66, and milestone docs through M75.

## Verification

- PowerShell parser check for `scripts/static-contract-audit.ps1`.
- Static contract audit reports sender safety checks as OK.

## Boundary

M75 is static triage only.

It does not prove Telegram delivery, DB write failure behavior, real Node process exit behavior, duplicate-send prevention, automatic retry, stale-lock recovery, M18, M20, or pilot readiness.
