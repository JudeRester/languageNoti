# M49 Implementation Log

Status: draft

## Goal

Put a compact next-steps operator card inside every generated evidence folder so the runtime operator can continue from the local evidence context without hunting through the full runbook.

## Changes

- `scripts/new-evidence-run.ps1` now generates `NEXT-STEPS.md`.
- The generated card includes the evidence path assignment, stop rules, runtime capture command, Telegram command smoke checklist, send capture commands, callback/template reminders, and audit profile commands.
- The generated evidence README now points to `NEXT-STEPS.md`.
- Added `docs/m49-evidence-next-steps-card.md`.
- Updated README and NEXT-RUNTIME-STEPS to mention the generated card.

## Verification

- Creating an evidence run should create `NEXT-STEPS.md` beside the other local templates.
- The card should keep `Status: NOT PASSED`.
- The card should point back to `NEXT-RUNTIME-STEPS.md` as canonical.
- The card should include M48 `-ListProfiles` before profile audit commands.

## Boundary

M49 does not collect runtime evidence, inspect Telegram screenshots, query PostgreSQL, or approve M20.

Runtime execution remains pending until a real machine provides Node.js, npm, Docker/PostgreSQL, network access, and a Telegram sandbox bot.
