# M69 Static Audit Summary

Status: draft

## Purpose

Show the static contract audit result directly in evidence audit output.

M66 and M68 made static checks more useful, and evidence folders preserve `00-static-contract-audit.*`. M69 makes M37 audit summarize that JSON instead of only checking file presence.

## Behavior

`scripts/audit-evidence-pack.ps1` now reports `static contract audit summary` as optional context:

- `OK` when `00-static-contract-audit.json` reports `ok=true`
- `WARN` when the JSON is missing, invalid, or reports required failures
- up to five required failure names when static contract audit did not pass

## Boundary

The summary is not runtime evidence.

It does not replace Prisma validation, migration execution, build, tests, Telegram smoke, M20 approval, or pilot evidence.
