# M31 Implementation Log

Status: implemented, runbook sync

## 2026-06-12

Synced pilot and evidence runbooks with the current MVP command surface.

## Goal

Make runtime evidence and pilot instructions reflect the commands implemented through M30:

- `/settings`
- `/remove`
- `/pause`
- `/resume`
- evidence run initializer

## Completed Work

- Updated M21 command smoke to include `/remove`, re-add, `/settings`, `/pause`, and `/resume`.
- Updated M23 local bot smoke command list to match M18/M21.
- Updated M20 pilot readiness gate so M18 smoke requires `/remove`, `/settings`, `/pause`, and `/resume`.
- Updated M6 pilot user script, user guide, and evidence checklist with `/remove` and `/settings`.
- Added guardrails that `/settings` should be exercised before `plan:once` because settings changes affect the next planning run.
- Added pilot evidence requirements for `user_settings` snapshots and vocabulary archive/re-add artifacts.

## Design Notes

- `/remove` is verified before planning so archived vocabulary is excluded from future planning.
- Re-add is included to prove archived terms can return to active planning.
- `/settings` is verified before planning so daily target, allowed window, and max pings evidence are visible in planned batches and daily state.
- `/pause` and `/resume` remain pilot safety controls.

## Not Yet Verified

The updates are documentation-only. Runtime command evidence is still pending until Node.js/npm/PostgreSQL and Telegram sandbox are available.

## Next Work

1. Run M30 evidence initializer on the pilot machine.
2. Execute M21 command smoke exactly as documented.
3. Attach screenshots or redacted logs to the evidence folder.
