# M49 Evidence Next Steps Card

Status: draft

## Purpose

Reduce runtime-day context switching by placing a compact operator command card inside each generated evidence folder.

M40 keeps the canonical command path in `NEXT-RUNTIME-STEPS.md`. M49 makes `scripts/new-evidence-run.sh` copy the immediate command sequence into the new evidence run as `NEXT-STEPS.md`.

## Generated File

Each evidence run now includes:

```text
NEXT-STEPS.md
RUNTIME-BLOCKERS.md
```

The card includes:

- the evidence folder assignment command
- runtime blocker handoff context
- stop rules
- static contract audit command
- runtime evidence precheck command
- runtime capture command
- Telegram command smoke checklist
- send capture commands using host `psql` and `DATABASE_URL`
- callback/template fill reminders
- M48 `--list-profiles` command
- pre-M42, pre-M20, and post-pilot audit commands

## When To Use

After creating an evidence folder:

```bash
./scripts/new-evidence-run.sh --name runtime
```

Open the generated `NEXT-STEPS.md` and follow it as the local operator card for that evidence folder.

## Boundaries

`NEXT-STEPS.md` is a convenience copy, not the source of truth.

The canonical runbook remains:

- `NEXT-RUNTIME-STEPS.md`

Creating the card does not prove runtime readiness, Telegram smoke, DB correctness, M18, M20, M21, or M6.
