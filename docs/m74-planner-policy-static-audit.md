# M74 Planner Policy Static Audit

Status: draft

## Purpose

Catch drift in the MVP exposure planning defaults before runtime evidence collection.

The MVP depends on a small set of operator-facing learning settings and exposure safety limits:

- N/day default
- allowed window default
- max pings/day default
- minimum ping interval default
- automatic batch size range

## Behavior

`scripts/static-contract-audit.ps1` now checks:

- `src/domain/defaults.ts`
- `src/scheduler/planner.ts`
- `src/exposure/message.ts`
- Prisma defaults in `prisma/schema.prisma`

Required static values:

- default timezone: `Asia/Seoul`
- default N/day: `10`
- default allowed window: `09:00-21:00`
- default max pings/day: `2`
- default minimum ping interval: `90` minutes
- planner minimum batch size: `3`
- planner maximum batch size: `8`
- automatic batch size uses `ceil(N/day / maxPingsPerDay)` clamped between min and max
- effective pings are capped by max pings/day and window capacity
- exposure messages reject more than `8` vocabulary items

## Boundary

M74 is static triage only.

It does not prove runtime planning behavior, timezone conversion, max-pings enforcement, allowed-window scheduling, Telegram message length, or carryover behavior.

The message guard proves only the static `8` vocabulary-item cap is present. It does not inspect rendered Telegram messages or prove UX quality.

Those still require tests and real runtime evidence.
