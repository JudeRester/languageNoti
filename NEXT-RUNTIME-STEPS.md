# Next Runtime Steps

Status: current

Use this on a real machine with Node.js 22+, npm 10+, Docker Compose, network access, and a Telegram sandbox bot token.

Do not use the current workspace as runtime evidence unless these tools are available there.

## 0. Stop Rules

Stop and do not send Telegram messages if any item is true:

- `git status --short` is not clean before runtime capture.
- `npm run preflight` does not report `"ok": true`.
- build or tests fail.
- Prisma migration targets the wrong database.
- M37 audit has required failures.
- sender state diagnostic reports unexplained stale, duplicate, window, max-pings, or paused-user risk rows.
- `send:once` or `exposure:once` reports `unrecordedCount` greater than 0 or an unrecorded outcome.
- the pilot user has not received the data notice.

Recurring scheduling remains off.

## 1. Prepare Env

```powershell
Copy-Item .env.example .env
notepad .env
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
. .\scripts\load-env.ps1 .env
if (!$env:DATABASE_URL) { throw "DATABASE_URL missing" }
if (!$env:TELEGRAM_BOT_TOKEN) { throw "TELEGRAM_BOT_TOKEN missing" }
```

Required `.env` intent:

- `APP_ENV=development`
- `DATABASE_URL` points to the local sandbox PostgreSQL database
- `TELEGRAM_BOT_TOKEN` is a sandbox bot token

## 2. Prerequisite Diagnostic

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\static-contract-audit.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\runtime-evidence-precheck.ps1
node --version
npm --version
docker --version
docker compose version
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\preflight-diagnostics.ps1
```

This is blocker triage only. It is not MVP evidence. If the static contract audit or precheck fails, fix the required failures before creating the evidence folder.

For machine-readable triage, both static audit and precheck support `-Json`.

If you create an evidence folder before every blocker is fixed, refresh its blocker card after each fix:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\update-runtime-blockers.ps1 -EvidencePath $evidence
```

Do not run runtime capture until `RUNTIME-BLOCKERS.md` says `PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED`.

## 3. Start Local PostgreSQL

```powershell
npm run db:up
npm run db:logs
```

Stop logs with `Ctrl+C` after the database is healthy.

## 4. Create Evidence Folder

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\new-evidence-run.ps1 -Name runtime
```

The generated folder includes a local `NEXT-STEPS.md` operator card for the same evidence run.

Set the printed folder path:

```powershell
$evidence = "evidence\mvp-YYYYMMDD-HHMMSS-runtime"
```

Do not commit the `evidence/` folder.

If `RUNTIME-BLOCKERS.md` says `NOT PASSED`, fix the listed required failures, then refresh the card:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\update-runtime-blockers.ps1 -EvidencePath $evidence
```

Continue only after `RUNTIME-BLOCKERS.md` says `PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED`.

## 5. Capture Runtime Gates

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath $evidence -Redact
```

This command stops by default if the worktree is dirty. Runtime evidence should prove the recorded commit.

Required outputs:

- `01-npm-install.txt`
- `02-prisma-validate.txt`
- `03-prisma-generate.txt`
- `04-prisma-migrate-deploy.txt`
- `05-preflight.txt`
- `06-build.txt`
- `07-test.txt`
- `runtime-capture-manifest.json`

## 6. Start Bot For Telegram Smoke

Open a second PowerShell terminal:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
. .\scripts\load-env.ps1 .env
npm run dev
```

In Telegram sandbox chat:

```text
/start
/add inevitable - impossible to avoid
/add subtle - not obvious
/add maintain - keep going
/remove subtle
/list
/add subtle - not obvious
/settings
/settings n 12
/settings window 09:00 21:00
/settings pings 2
/today
/pause
/resume
```

Save screenshots or redacted logs as:

- `09-telegram-command-smoke.png`
- `10-telegram-settings-remove-pause.png`

## 7. Capture Plan And Send

Only continue if runtime gates passed and Telegram command smoke succeeded.

Settings commands must be completed before `plan:once`. Existing planned batches are not rewritten by later settings changes.

Host `psql` path:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath $evidence -IncludeSend -FailOnSenderRisk -Redact
```

Docker Compose `psql` path:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath $evidence -IncludeSend -FailOnSenderRisk -UseDockerComposeForSenderState -Redact
```

Required send outputs:

- `11-plan-once.txt`
- `12-sender-state-before-send.txt`
- `13-send-once.txt`

Manual diagnostic equivalent only:

```powershell
npm run plan:once
.\scripts\check-sender-state.ps1 -FailOnRisk
npm run send:once
```

Docker Compose sender-state equivalent:

```powershell
npm run plan:once
.\scripts\check-sender-state.ps1 -UseDockerCompose -FailOnRisk
npm run send:once
```

Manual send commands can help debug failures, but they do not create the `runtime-capture-manifest.json` `includeSend` flag or required send step records. Use `capture-runtime-evidence.ps1 -IncludeSend -FailOnSenderRisk` for M37 profile-passing evidence.

If you will run the callback-focused audit, also capture the combined exposure command after the send path is safe:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath $evidence -IncludeSend -IncludeExposureOnce -FailOnSenderRisk -Redact
```

Docker Compose equivalent:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath $evidence -IncludeSend -IncludeExposureOnce -FailOnSenderRisk -UseDockerComposeForSenderState -Redact
```

Manual diagnostic equivalent only:

```powershell
npm run exposure:once *>&1 | Tee-Object "$evidence\38-exposure-once.txt"
```

Manual exposure commands can help debug failures, but they do not create the `runtime-capture-manifest.json` `includeExposureOnce` flag or the required `exposure once -> 38-exposure-once.txt` step. Use `capture-runtime-evidence.ps1 -IncludeExposureOnce` for `exposure-callback`, `pre-m42`, or `pre-m20` audit evidence.

## 8. Exercise Callbacks

In Telegram:

- tap the exposure read/open button
- tap the review CTA
- answer at least one review item
- try one duplicate tap or stale-looking callback if safe

Save screenshots or redacted logs as:

- `39-exposure-callback-smoke.png`
- `40-review-callback-smoke.png`

Then collect M21 SQL snapshots from:

- `docs/m21-runtime-evidence-queries.md`

Run the callback-focused audit before continuing:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile exposure-callback
```

## 9. Fill Local Templates

In the evidence folder:

- fill `DATA-NOTICE.md`
- update `CHECKLIST.md`
- dry-review or fill `STOP-DRILL.md`
- fill `SENDER-RECOVERY-NOTE.md` only if sender risk is observed
- leave `M42-OPERATOR-MATRIX.md` as `NOT REVIEWED` until M37 has no required failures
- leave `M20-DECISION.md` as `NOT DECIDED` until M42 is complete

## 10. Audit Evidence Before M42

Before M42 review:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -ListProfiles
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile pre-m42
```

If this fails, do not treat the pack as passing.

This profile requires the M21 DB snapshot and duplicate-check files `14` through `33`.
It also requires callback smoke evidence files `39` and `40`.

## 11. Apply Operator Decision Matrix

Fill:

- `M42-OPERATOR-MATRIX.md`

Use the source guide if needed:

- `docs/m42-pre-m20-operator-decision-matrix.md`
- `docs/m44-operator-stop-drill.md`

If M42 is red or any immediate no-go is true, set M20 to no-go and do not start the pilot.

If stale `sending`, failed, blocked, rate-limited, network, unknown, or duplicate-send risk appears, fill:

- `SENDER-RECOVERY-NOTE.md`

Use:

- `docs/m45-sender-recovery-note.md`

## 12. Fill M20 Decision

Fill:

- `M20-DECISION.md`

Use:

- `docs/m20-pilot-readiness-gate.md`

Then update:

- `CHECKLIST.md`

## 13. Final Pre-M20 Audit

Before treating M20 as passed:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -ListProfiles
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile pre-m20
```

If this fails, do not treat the pack as passing.

This profile requires the M21 DB snapshot and duplicate-check files `14` through `33`.
It also requires callback smoke evidence files `39` and `40`.

## 14. Decide

Apply:

- `docs/m18-mvp-smoke-checklist.md`
- `docs/m20-pilot-readiness-gate.md`

If M20 is go, run the 1-user pilot manually with `plan:once` and `send:once`.

During the pilot, fill:

- `M46-DAILY-PILOT-LOG.md`

After the pilot, fill:

- `M46-FINAL-METRICS.md`

Then audit pilot evidence:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile post-pilot -WarnOnly
```

This profile requires the M21 pilot metric files `34` through `37`.

Do not enable recurring scheduling until M33 is accepted with evidence.

## Out Of Scope

This checklist does not:

- create a Telegram bot token
- prove production deployment readiness
- enable recurring scheduling
- replace M18, M20, or M6
- treat dry-run manifests as passing evidence
- verify screenshot contents automatically
- run or evaluate AI content generation
