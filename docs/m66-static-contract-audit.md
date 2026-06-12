# M66 Static Contract Audit

Status: draft

## Purpose

Catch repository contract drift before runtime evidence collection.

This workspace cannot run Node.js, npm, Docker, or PostgreSQL, but it can still verify that the files, package scripts, Prisma schema names, table mappings, and key uniqueness constraints expected by the MVP evidence flow are present.

## Command

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\static-contract-audit.ps1
```

JSON output:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\static-contract-audit.ps1 -Json
```

## Behavior

The audit checks:

- required evidence scripts and docs
- M60-M81 evidence handoff docs
- `package.json` Node/npm engines
- required npm scripts for preflight, planning, sending, build, tests, Docker database, and Prisma
- MVP bot command surface and absence of standalone `/review`
- MVP planning defaults, Prisma defaults, batch-size policy, and exposure message item cap
- sender unrecorded-outcome and shared exit-helper contracts
- exposure CTA and review callback safety contracts
- operator-facing callback evidence requirements for M42/M20
- non-empty wildcard evidence files
- runtime blocker refresh command and card source-summary requirements
- runtime precheck refresh-before-capture next-step output
- evidence audit requirements for passed runtime precheck and blocker-card status
- required Prisma models and enums
- required Prisma table mappings
- key uniqueness contracts for vocabulary, daily state, exposure batches, batch items, review sessions, and review answers
- after M68, required initial migration enum/table/index/foreign-key statements

`scripts/runtime-evidence-precheck.ps1` now runs the static contract audit as a required precheck.

`scripts/new-evidence-run.ps1` captures the static audit output as:

- `00-static-contract-audit.txt`
- `00-static-contract-audit.json`
- `00-static-contract-audit-exit-codes.txt`

`scripts/audit-evidence-pack.ps1` checks those files as optional triage records.

After M69, the evidence audit also summarizes `00-static-contract-audit.json` as optional contract context.

After M70, the evidence audit also prints next actions for required failures.

After M71, the evidence audit can require M21 DB snapshot and duplicate-check files.

After M72, the post-pilot evidence audit can require M21 pilot metric files.

After M73, the static audit also checks MVP bot command wiring.

After M74, the static audit also checks planner/default settings policy constants and exposure message item-cap guardrails.

After M75, the static audit also checks sender unrecorded-outcome and run-exit guardrails.

After M76, the static audit also checks exposure CTA and review callback safety guardrails.

After M78, the static audit also checks that M42/M20 source docs and generated templates require exposure-once, callback smoke files, and `exposure-callback` audit output, and that wildcard evidence files cannot be empty.

After M79, the static audit also checks that runtime blocker cards can be refreshed, that blocker source summaries are generated, and that runtime runbooks route operators through blocker refresh before capture.

After M80, the static audit also checks that `runtime-evidence-precheck.ps1` requires the blocker refresh script and prints refresh-before-capture next commands.

After M81, the static audit also checks that evidence audit fails missing or failed runtime prechecks and requires a passed `RUNTIME-BLOCKERS.md` status.

After M82, the static audit also checks that required evidence files are tied to matching runtime capture manifest step records, and that `-RequireExposureOnce` is tied to both the `includeExposureOnce` manifest flag and the `exposure once -> 38-exposure-once.txt` manifest step.

After M83, the static audit also checks that missing send and exposure-once manifest flags have specific audit next actions.

After M84, the static audit also checks that manual send/exposure commands are documented as diagnostic-only and that callback/pre-M42 capture commands use one manifest-backed run with both `-IncludeSend` and `-IncludeExposureOnce`.

After M85, the static audit also checks that runtime capture writes manifest commit provenance and that evidence audit compares manifest commit/path against `commit.txt` and the audited folder.

After M86, the static audit also checks that manifest commit/path provenance failures have specific next actions and that generated evidence-folder `NEXT-STEPS.md` cards mention manifest provenance.

## Boundary

Passing M66 means the repository still matches the expected static MVP contracts checked by this script.

The Prisma and migration checks are string-based guardrails. They can catch obvious drift, but they can still miss schema or SQL errors and report false confidence.

Passing migration text checks does not mean PostgreSQL accepted the migration.

It does not prove Prisma validation, migrations, build, tests, Telegram delivery, M20 approval, or pilot readiness.
