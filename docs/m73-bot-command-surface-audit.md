# M73 Bot Command Surface Audit

Status: draft

## Purpose

Catch accidental drift in the MVP Telegram command surface before runtime evidence collection.

Verification Gates define the MVP commands and explicitly keep review entry tied to exposure CTA callbacks rather than a standalone `/review` command.

## Behavior

`scripts/static-contract-audit.ps1` now checks `src/bot/grammy-bot.ts` for the required MVP commands:

- `/start`
- `/help`
- `/add`
- `/remove`
- `/list`
- `/today`
- `/settings`
- `/pause`
- `/resume`

It also checks that no standalone `bot.command("review", ...)` route is wired.

Declared bot commands must stay within the allowed surface:

- required MVP commands
- `/archive` as a compatibility alias for `/remove`

## Boundary

M73 is a static guardrail only.

It does not prove Telegram delivery, command behavior, callback behavior, or runtime bot startup.

The existing `/archive` alias is allowed as compatibility surface, but it is not part of the MVP required command list.
