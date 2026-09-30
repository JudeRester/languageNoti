# M73 Implementation Log

## Goal

Guard the MVP Telegram command surface against static drift before runtime evidence collection.

## Changes

- Added `src/bot/grammy-bot.ts` presence to `scripts/static-contract-audit.ps1`.
- Added static checks for MVP command wiring:
  - `/start`
  - `/help`
  - `/add`
  - `/remove`
  - `/list`
  - `/today`
  - `/settings`
  - `/pause`
  - `/resume`
- Added a static absence check for standalone `bot.command("review", ...)`.
- Added a command allow-list check that permits the MVP command list plus `/archive`.
- Added `docs/m73-bot-command-surface-audit.md`.
- Updated README, Bot Commands, Verification Gates, M38, M66, and milestone docs through M73.

## Verification

- PowerShell parser check for `scripts/static-contract-audit.ps1`.
- Static contract audit reports MVP bot command checks as OK.
- Static contract audit reports `bot command:no standalone review` as OK.

## Boundary

M73 is static triage only.

It does not prove Telegram delivery, command behavior, callback behavior, runtime startup, M18, M20, or pilot readiness.

The `/archive` alias remains allowed as compatibility surface but is not a required MVP command.
