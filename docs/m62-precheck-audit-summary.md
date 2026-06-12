# M62 Precheck Audit Summary

Status: draft

## Purpose

Show the M60 runtime evidence precheck result directly in the M37 evidence audit output.

M61 preserved the precheck files inside each generated evidence folder. M62 makes the audit read `00-runtime-evidence-precheck.json` and print a short optional summary.

## Behavior

`scripts/audit-evidence-pack.ps1` now reports:

- whether the precheck JSON parsed
- whether the precheck reported `ok=true`
- required failure count
- warning count
- up to five required failure names when the precheck did not pass

The summary is optional triage context. A failing precheck summary is reported as `WARN`, not as required runtime evidence failure.

## Boundary

M62 does not make the MVP runtime-ready.

Passing runtime evidence still requires the M36 runtime capture files, a passing M37 audit, Telegram smoke evidence, M42 review, M20 decision, and pilot evidence.
