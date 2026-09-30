# M74 Implementation Log

## Goal

Guard MVP planning defaults and batch-size policy against static drift before runtime evidence collection.

## Changes

- Added `src/domain/defaults.ts` and `src/scheduler/planner.ts` checks to `scripts/static-contract-audit.ps1`.
- Added Prisma default checks and `src/exposure/message.ts` item-cap checks.
- Static audit now verifies:
  - default timezone `Asia/Seoul`
  - default N/day `10`
  - default allowed window `09:00-21:00`
  - default max pings/day `2`
  - default minimum ping interval `90`
  - planner min batch size `3`
  - planner max batch size `8`
  - automatic batch size clamp from `ceil(N/day / maxPingsPerDay)`
  - exposure message guard against more than `8` vocabulary items
- Added `docs/m74-planner-policy-static-audit.md`.
- Updated README, Verification Gates, M38, M66, and milestone docs through M74.

## Verification

- PowerShell parser check for `scripts/static-contract-audit.ps1`.
- Static contract audit reports planner/default setting checks as OK.

## Boundary

M74 is static triage only.

It does not prove runtime planning behavior, timezone conversion, allowed-window scheduling, max-pings enforcement, rendered Telegram content quality, carryover behavior, M18, M20, or pilot readiness.
