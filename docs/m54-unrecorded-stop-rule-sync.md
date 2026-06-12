# M54 Unrecorded Stop Rule Sync

Status: draft

## Purpose

Keep operator stop rules aligned with M52.

M52 made both `send:once` and `exposure:once` exit nonzero when sender output has unrecorded outcomes. M54 updates the operator-facing stop-rule text so it does not mention only `send:once`.

## Updated Rule

Stop and do not send more Telegram messages if either command reports `unrecordedCount` greater than 0 or an unrecorded outcome:

- `npm run send:once`
- `npm run exposure:once`

If `exposure:once` fails this way, remember that planning rows may already have been created before the sender stopped.

## Boundary

M54 is documentation alignment only.

The actual command behavior was implemented in M51 and M52.
