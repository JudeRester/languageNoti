# M64 Runtime Blocker Card

Status: draft

## Purpose

Generate a compact runtime handoff card inside each evidence folder.

M63 made precheck failures actionable with `action` hints. M64 copies the important failures and warnings into `RUNTIME-BLOCKERS.md` so an operator can see the current no-go state without opening JSON.

## Behavior

`scripts/new-evidence-run.ps1` now creates `RUNTIME-BLOCKERS.md` when diagnostics are not skipped.

The card includes:

- current status
- commit
- precheck `ok`
- required failure count
- warning count
- required failures with `Next:` actions
- warnings with `Next:` actions
- the next runtime evidence commands to run after blockers are fixed

`scripts/audit-evidence-pack.ps1` checks the card as optional handoff context.

## Boundary

The card is not runtime evidence.

It does not replace M36 runtime capture, M37 required evidence audit, Telegram smoke evidence, M42 review, M20 decision, or pilot evidence.
