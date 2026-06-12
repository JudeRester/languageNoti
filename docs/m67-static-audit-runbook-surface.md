# M67 Static Audit Runbook Surface

Status: draft

## Purpose

Make the M66 static contract audit visible in the operator runbooks.

M66 added the audit and connected it to precheck/evidence capture, but runtime-day operators should see the command directly before capture starts.

## Changes

- `NEXT-RUNTIME-STEPS.md` now runs `scripts/static-contract-audit.ps1` before `scripts/runtime-evidence-precheck.ps1`.
- Generated evidence `NEXT-STEPS.md` cards now include the same static audit command.
- `docs/m49-evidence-next-steps-card.md` now lists the static audit command as part of generated card content.

## Boundary

The static audit remains triage only.

It does not replace runtime capture, Prisma validation, migrations, build, tests, Telegram smoke, M20 approval, or pilot evidence.
