# M26 Implementation Log

Status: implemented, pending runtime verification

## 2026-06-12

Added the MVP settings command slice.

## Goal

Let the user view and change the three core learning settings from Telegram:

- N/day
- allowed time window
- max pings/day

## Completed Work

- Added `/settings` command wiring.
- Added settings command parsing and formatting.
- Added `UserRepository.updateSettings`.
- Implemented settings updates for Prisma and in-memory repositories.
- `/settings` shows current settings.
- `/settings n 15` or `/settings target 15` updates N/day.
- `/settings window 09:00 21:00` updates the allowed window.
- `/settings window 09:00-21:00` is also accepted.
- `/settings pings 3` updates max pings/day.
- Invalid values return a user-facing error.
- In-memory `/today` now reflects updated daily target settings.
- Added command-service, parser, and Prisma repository tests.
- Rewrote the bot command note to match the narrow M26 settings scope.

## Design Notes

- Bounds are enforced at the command layer: N/day 1-50, pings 1-5, same-day HH:mm windows.
- Settings changes affect the next planning run.
- Existing scheduled batches are not replanned or deleted by this command.
- The command intentionally does not change `minPingIntervalMinutes`, carryover, timezone, or batch size mode in M26.
- A subagent review flagged the settings docs and Prisma path as the main risks; both were addressed with doc cleanup and repository-level tests.

## Not Yet Verified

The local workspace still does not expose `node` or `npm`, so the new tests have not been executed here.

## Next Work

1. Run `npm test` in CI or a real Node/npm runtime.
2. Run M18 smoke with `/settings` before planning.
3. Decide whether same-day scheduled batches should be recalculated after settings changes.
