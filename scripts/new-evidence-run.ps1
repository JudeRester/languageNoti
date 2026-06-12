param(
  [string]$Root = "evidence",
  [string]$Name = "",
  [switch]$SkipDiagnostics
)

$ErrorActionPreference = "Stop"

function Get-SafeName {
  param([string]$Value)

  $trimmed = $Value.Trim()
  if ($trimmed.Length -eq 0) {
    return ""
  }

  return ($trimmed -replace "[^A-Za-z0-9_.-]", "-")
}

function Write-TextFile {
  param(
    [string]$Path,
    [string]$Content
  )

  $Content | Set-Content -LiteralPath $Path -Encoding UTF8
}

function Invoke-Capture {
  param(
    [string]$Path,
    [scriptblock]$Command
  )

  try {
    $output = & $Command 2>&1 | Out-String
    $exitCode = $LASTEXITCODE
    if ($null -eq $exitCode) {
      $exitCode = 0
    }
    Write-TextFile $Path $output
    return $exitCode
  } catch {
    Write-TextFile $Path $_.Exception.Message
    return 1
  }
}

function Get-GitText {
  param([string[]]$GitArgs)

  try {
    $previousErrorActionPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    $output = & git -c core.autocrlf=false @GitArgs 2>&1 | Out-String
    $ErrorActionPreference = $previousErrorActionPreference
    if ($LASTEXITCODE -ne 0) {
      return "git command failed: git $($GitArgs -join ' ')"
    }
    $trimmed = $output.Trim()
    if ($trimmed.Length -eq 0) {
      return ""
    }
    return $trimmed
  } catch {
    $ErrorActionPreference = "Stop"
    return "git unavailable"
  }
}

function Write-PrecheckBlockerCard {
  param(
    [string]$EvidencePath,
    [string]$PrecheckJsonPath,
    [object]$PrecheckTextExitCode = "unknown",
    [object]$PrecheckJsonExitCode = "unknown"
  )

  $cardPath = Join-Path $EvidencePath "RUNTIME-BLOCKERS.md"
  if (!(Test-Path -LiteralPath $PrecheckJsonPath)) {
    $missingLines = @(
      "# Runtime Blockers",
      "",
      "Status: NOT PASSED",
      "",
      '`00-runtime-evidence-precheck.json` was not found.',
      "",
      "Do not treat this evidence folder as runtime-ready."
    )
    Write-TextFile $cardPath ($missingLines -join [Environment]::NewLine)
    return
  }

  try {
    $precheck = Get-Content -LiteralPath $PrecheckJsonPath -Raw | ConvertFrom-Json
  } catch {
    $invalidLines = @(
      "# Runtime Blockers",
      "",
      "Status: NOT PASSED",
      "",
      '`00-runtime-evidence-precheck.json` could not be parsed.',
      "",
      "Do not treat this evidence folder as runtime-ready."
    )
    Write-TextFile $cardPath ($invalidLines -join [Environment]::NewLine)
    return
  }

  $requiredFailures = @($precheck.checks | Where-Object { $_.required -eq $true -and $_.ok -ne $true })
  $warnings = @($precheck.checks | Where-Object { $_.required -ne $true -and $_.ok -ne $true })
  $staticFailures = @($requiredFailures | Where-Object { $_.name -eq "static contract audit" -or $_.name -like "static:*" })
  $diagnosticFailures = @($requiredFailures | Where-Object { $_.name -eq "preflight diagnostics" -or $_.name -like "diagnostic:*" })
  $repositoryFailures = @($requiredFailures | Where-Object { $_.name -notlike "static:*" -and $_.name -notlike "diagnostic:*" -and $_.name -ne "static contract audit" -and $_.name -ne "preflight diagnostics" })
  $staticWarnings = @($warnings | Where-Object { $_.name -like "static:*" })
  $diagnosticWarnings = @($warnings | Where-Object { $_.name -like "diagnostic:*" })
  $status = if ($precheck.ok -eq $true -and $requiredFailures.Count -eq 0) { "PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED" } else { "NOT PASSED" }

  $lines = New-Object System.Collections.Generic.List[string]
  $lines.Add("# Runtime Blockers")
  $lines.Add("")
  $lines.Add("Status: $status")
  $lines.Add("")
  $lines.Add('This card is generated from `00-runtime-evidence-precheck.json`.')
  $lines.Add("")
  $lines.Add("It is blocker triage only. It does not prove runtime readiness, Telegram smoke, M20 approval, or pilot readiness.")
  $lines.Add("")
  $lines.Add("## Summary")
  $lines.Add("")
  $lines.Add("- Checked at: $($precheck.checkedAt)")
  $lines.Add("- Commit: $($precheck.commit)")
  $lines.Add("- Env path: $($precheck.envPath)")
  $lines.Add("- Precheck ok: $($precheck.ok)")
  $lines.Add("- Precheck text exit code: $PrecheckTextExitCode")
  $lines.Add("- Precheck JSON exit code: $PrecheckJsonExitCode")
  $lines.Add("- Required failures: $($requiredFailures.Count)")
  $lines.Add("- Warnings: $($warnings.Count)")
  $lines.Add("- Static contract required failures: $($precheck.staticContractRequiredFailures)")
  $lines.Add("- Diagnostic required failures: $($precheck.diagnosticsRequiredFailures)")
  $lines.Add("")

  $lines.Add("## Blocking Sources")
  $lines.Add("")
  $lines.Add("- Repository/static contract blockers: $($staticFailures.Count)")
  $lines.Add("- Local runtime diagnostic blockers: $($diagnosticFailures.Count)")
  $lines.Add("- Repository handoff blockers: $($repositoryFailures.Count)")
  $lines.Add("- Static warnings: $($staticWarnings.Count)")
  $lines.Add("- Diagnostic warnings: $($diagnosticWarnings.Count)")
  $lines.Add("")

  if ($requiredFailures.Count -gt 0) {
    $lines.Add("## Required Failures")
    $lines.Add("")
    foreach ($check in $requiredFailures) {
      $lines.Add("- $($check.name): $($check.status) - $($check.detail)")
      if (![string]::IsNullOrWhiteSpace($check.action)) {
        $lines.Add("  Next: $($check.action)")
      }
    }
    $lines.Add("")
  }

  if ($warnings.Count -gt 0) {
    $lines.Add("## Warnings")
    $lines.Add("")
    foreach ($check in $warnings) {
      $lines.Add("- $($check.name): $($check.status) - $($check.detail)")
      if (![string]::IsNullOrWhiteSpace($check.action)) {
        $lines.Add("  Next: $($check.action)")
      }
    }
    $lines.Add("")
  }

  $lines.Add("## Refresh Command")
  $lines.Add("")
  $lines.Add("Run this again after fixing blockers:")
  $lines.Add("")
  $lines.Add('```powershell')
  $lines.Add("powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\update-runtime-blockers.ps1 -EvidencePath `"$EvidencePath`"")
  $lines.Add('```')
  $lines.Add("")
  $lines.Add("## Next Valid Command")
  $lines.Add("")
  if ($requiredFailures.Count -eq 0) {
    $lines.Add("Precheck has no required failures. Continue with runtime capture:")
    $lines.Add("")
    $lines.Add('```powershell')
    $lines.Add("powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath `"$EvidencePath`" -Redact")
    $lines.Add('```')
  } else {
    $lines.Add("Do not run runtime capture yet. Fix required failures, then refresh this card.")
  }

  Write-TextFile $cardPath ($lines -join [Environment]::NewLine)
}

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$safeName = Get-SafeName $Name
$folderName = if ($safeName.Length -gt 0) { "mvp-$stamp-$safeName" } else { "mvp-$stamp" }
$evidence = Join-Path $Root $folderName
$suffix = 1
while (Test-Path -LiteralPath $evidence) {
  $folderName = if ($safeName.Length -gt 0) { "mvp-$stamp-$safeName-$suffix" } else { "mvp-$stamp-$suffix" }
  $evidence = Join-Path $Root $folderName
  $suffix += 1
}

New-Item -ItemType Directory -Path $evidence | Out-Null

$commit = "unknown"
$gitStatus = Get-GitText @("status", "--short")
$gitDiffStat = Get-GitText @("diff", "--stat")
$commit = Get-GitText @("rev-parse", "HEAD")

if ($gitStatus.Length -eq 0) {
  $gitStatus = "clean"
}
if ($gitDiffStat.Length -eq 0) {
  $gitDiffStat = "no unstaged diff"
}

Write-TextFile (Join-Path $evidence "commit.txt") $commit
Write-TextFile (Join-Path $evidence "git-status.txt") $gitStatus
Write-TextFile (Join-Path $evidence "git-diff-stat.txt") $gitDiffStat

$manifest = @"
# MVP Evidence Run

Created: $(Get-Date -Format "o")
Commit: $commit
Git status: see git-status.txt
Git diff stat: see git-diff-stat.txt
Initial gate status: NOT PASSED - pending runtime verification

## Purpose

Collect one runtime evidence pack for the Telegram SRS MVP.

## Canonical Flow

Use `NEXT-STEPS.md` in this evidence folder for the local operator command card.

1. Run M23 local runtime bootstrap.
2. Capture M21 runtime command output and SQL snapshots.
3. Complete M18 smoke checklist.
4. Run M37 evidence audit.
5. Apply M42 operator matrix.
6. Fill M20 pilot go/no-go decision.
7. Run final pre-M20 audit with decision and matrix requirements.
8. If approved, collect M6 7-day pilot evidence.

## Important

- Do not commit this evidence folder.
- Redact Telegram ids, chat ids, message ids, database URLs, and tokens before sharing.
- preflight-diagnostics output is prerequisite triage only; it does not prove runtime readiness.
- npm run preflight with "ok: true" is the no-send runtime gate.

## References

- docs/m23-local-runtime-bootstrap.md
- docs/m21-runtime-evidence-queries.md
- docs/m36-runtime-evidence-capture.md
- docs/m37-evidence-pack-audit.md
- docs/m42-pre-m20-operator-decision-matrix.md
- docs/m44-operator-stop-drill.md
- docs/m45-sender-recovery-note.md
- docs/m46-pilot-daily-evidence.md
- docs/m47-evidence-audit-profiles.md
- docs/m48-audit-profile-discovery.md
- docs/m49-evidence-next-steps-card.md
- docs/m51-unrecorded-send-outcome.md
- docs/m52-exposure-once-unrecorded-exit.md
- docs/m53-capture-manifest-on-failure.md
- docs/m54-unrecorded-stop-rule-sync.md
- docs/m55-review-cta-opened-gate.md
- docs/m18-mvp-smoke-checklist.md
- docs/m20-pilot-readiness-gate.md
- docs/m6-pilot-runbook.md
- NEXT-RUNTIME-STEPS.md
- Projects/Telegram SRS Bot/Verification Gates.md
"@

Write-TextFile (Join-Path $evidence "README.md") $manifest

$nextSteps = @'
# Evidence Run Next Steps

Status: NOT PASSED

Evidence folder:

```powershell
$evidence = "__EVIDENCE_PATH__"
```

This file is a local operator card for the evidence folder. The canonical source remains `NEXT-RUNTIME-STEPS.md`.

## Stop First

Do not send Telegram messages if any item is true:

- `git status --short` is not clean before runtime capture.
- `npm run preflight` does not report `"ok": true`.
- build or tests fail.
- Prisma migration targets the wrong database.
- sender state diagnostic reports unexplained risk rows.
- `send:once` or `exposure:once` reports `unrecordedCount` greater than 0 or an unrecorded outcome.
- the pilot user has not received the data notice.

## 1. Runtime Gates

Static contract and precheck before capture:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\static-contract-audit.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\runtime-evidence-precheck.ps1
```

These commands are triage only. They do not replace runtime capture.
Use `-Json` with either command when you need machine-readable blocker details.

If `RUNTIME-BLOCKERS.md` says `NOT PASSED`, fix required failures and refresh this evidence folder:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\update-runtime-blockers.ps1 -EvidencePath $evidence
```

Continue only after `RUNTIME-BLOCKERS.md` says `PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED`.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath $evidence -Redact
```

`capture-runtime-evidence.ps1` stops by default if the tracked worktree is dirty. Use `-AllowDirtyWorktree` only for debugging; dirty captures do not count as passing evidence.

Required files:

- `01-npm-install.txt`
- `02-prisma-validate.txt`
- `03-prisma-generate.txt`
- `04-prisma-migrate-deploy.txt`
- `05-preflight.txt`
- `06-build.txt`
- `07-test.txt`
- `runtime-capture-manifest.json`

`runtime-capture-manifest.json` must record this evidence folder path and the same commit as `commit.txt`.

## 2. Telegram Command Smoke

Run the bot in a second terminal:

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

## 3. Plan And Send

Only continue after runtime gates and Telegram command smoke pass.

Host `psql` path:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath $evidence -IncludeSend -FailOnSenderRisk -Redact
```

Docker Compose `psql` path:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath $evidence -IncludeSend -FailOnSenderRisk -UseDockerComposeForSenderState -Redact
```

Before the callback-focused audit, capture exposure:once evidence:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath $evidence -IncludeSend -IncludeExposureOnce -FailOnSenderRisk -Redact
```

Docker Compose equivalent:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath $evidence -IncludeSend -IncludeExposureOnce -FailOnSenderRisk -UseDockerComposeForSenderState -Redact
```

## 4. Callbacks And Templates

In Telegram:

- tap the exposure read/open button
- tap the review CTA
- answer at least one review item
- try one duplicate tap or stale-looking callback if safe

Save screenshots or redacted logs as:

- `39-exposure-callback-smoke.png`
- `40-review-callback-smoke.png`

Then fill:

- `DATA-NOTICE.md`
- `CHECKLIST.md`
- `STOP-DRILL.md`
- `M42-OPERATOR-MATRIX.md`
- `M20-DECISION.md`

Fill `SENDER-RECOVERY-NOTE.md` only if sender risk appears.

## 5. Audit

List audit profiles:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -ListProfiles
```

After callback smoke:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile exposure-callback
```

Before M42:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile pre-m42
```

Before treating M20 as passed:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile pre-m20
```

After the 7-day pilot:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile post-pilot -WarnOnly
```

## Boundaries

Creating this file does not prove M18, M20, M21, or M6. Treat the evidence pack as passing only after real runtime, Telegram, database, audit, and human go/no-go evidence exist.
'@

$nextSteps = $nextSteps.Replace("__EVIDENCE_PATH__", $evidence)

Write-TextFile (Join-Path $evidence "NEXT-STEPS.md") $nextSteps

$checklist = @"
# MVP Evidence Checklist

Initial status: NOT PASSED

This checklist starts unchecked by design. Creating this folder does not satisfy M18, M20, or M21.

## Runtime Gates

- [ ] npm install
- [ ] npm run prisma:validate
- [ ] npm run prisma:generate
- [ ] npm run prisma:migrate:deploy
- [ ] npm run preflight
- [ ] npm run build
- [ ] npm test

## Command Smoke

- [ ] /start
- [ ] /add
- [ ] /remove
- [ ] /list
- [ ] /settings
- [ ] /today
- [ ] /pause
- [ ] /resume

## Planning And Sending

- [ ] plan:once creates expected batches
- [ ] repeated plan:once is idempotent
- [ ] pre-send operator sender-state inspection captured
- [ ] send:once sends expected batches
- [ ] sender unrecordedCount: 0 for the send command used
- [ ] repeated send:once does not duplicate sends
- [ ] paused user is not sent messages

## Callback Smoke

- [ ] read-only exposure callback marks opened state
- [ ] read-only exposure callback does not start review
- [ ] review CTA starts or resumes review
- [ ] duplicate CTA does not create duplicate source sessions
- [ ] hint callback updates current item only
- [ ] answer callback records one answer per sequence
- [ ] wrong-user callback is rejected or stale-handled
- [ ] 39-exposure-callback-smoke evidence saved
- [ ] 40-review-callback-smoke evidence saved

## State And Metrics

- [ ] /today reconciles with DB state
- [ ] weak review answers affect next planning priority
- [ ] allowed-window violations: zero
- [ ] max-pings violations: zero
- [ ] duplicate batches: zero
- [ ] duplicate Telegram message ids: zero
- [ ] duplicate review answers: zero

## Pilot Gate

- [ ] data notice sent
- [ ] operator stop drill completed or dry-run reviewed
- [ ] stop drill confirms pause and process stop within 10 minutes
- [ ] M18 smoke evidence complete
- [ ] M20 go/no-go decision recorded
- [ ] M46 daily pilot log complete after pilot
- [ ] M46 final metrics complete after pilot
- [ ] stop procedure confirmed
- [ ] evidence redacted before sharing
"@

Write-TextFile (Join-Path $evidence "CHECKLIST.md") $checklist

$dataNotice = @"
# Data Notice Evidence

Status: NOT SENT

Use the notice text from docs/m20-pilot-readiness-gate.md before the first real pilot send.

## Record

- Sent at:
- Sent by:
- Sent to pilot user:
- Evidence file or screenshot:
- Notes:

## Notice Text

This pilot stores your Telegram user id, words you add, notification send logs, button taps, review answers, and daily learning counts.

The goal is to check whether lightweight word exposure works without pressure. Review is optional. You can pause with /pause at any time.

After the 7-day pilot, we can delete or export your pilot data on request.
"@

Write-TextFile (Join-Path $evidence "DATA-NOTICE.md") $dataNotice

$stopDrill = @"
# Operator Stop Drill

Status: NOT RUN

Use docs/m44-operator-stop-drill.md.

## Trigger

- Trigger:
- Drill type: dry review / runtime drill / incident response

## Timer Record

- Started at:
- Pause command sent at:
- Pause reply observed at:
- DB paused status confirmed at:
- Bot process stopped at:
- Evidence preserved at:
- Confirmed at:
- Total minutes:
- Operator:

## Evidence

- Telegram screenshot or redacted log:
- DB paused status snapshot:
- Sender state diagnostic after stop:
- Bot process stop evidence:
- Notes:

## Pass Criteria

- [ ] Total elapsed time is 10 minutes or less.
- [ ] Pilot user status is confirmed paused in DB.
- [ ] Bot process is stopped or known not to be running.
- [ ] No new send is executed after the stop without a new M20 decision.
- [ ] Evidence is preserved in this evidence folder.

## Fail Criteria

Mark M20 as no-go if any item is checked:

- [ ] Pause cannot be sent or confirmed.
- [ ] DB status cannot be inspected.
- [ ] Bot process cannot be stopped.
- [ ] Elapsed time is greater than 10 minutes.
- [ ] Another send occurs after the stop drill begins.
- [ ] Evidence is missing or contradictory.

## Decision

- Result: pass / fail / dry-reviewed-only
- Follow-up:
"@

Write-TextFile (Join-Path $evidence "STOP-DRILL.md") $stopDrill

$senderRecoveryNote = @"
# Sender Recovery Note

Status: NOT NEEDED

Use docs/m45-sender-recovery-note.md if a sender risk is found.

This note is not required for a clean evidence run. Fill it when M34, M37, M42, M44, or runtime evidence shows stale sending, failed, blocked, rate-limited, network, unknown, or duplicate-send risk.

## Trigger

- Batch id:
- User id:
- Learning date:
- Current DB status:
- Failure type: stale_sending / failed / blocked / rate_limited / network / unknown / duplicate_send / db_telegram_mismatch
- Detected at:
- Detected by:
- Evidence files:

## Required Checks

- [ ] STOP-DRILL.md completed first if send risk is active.
- [ ] M34 sender diagnostics captured.
- [ ] exposure_batches row inspected.
- [ ] exposure_events rows inspected if any delivery may have happened.
- [ ] Telegram screenshot or redacted log checked.
- [ ] Duplicate-send risk reviewed.
- [ ] M33 policy reviewed.

## Delivery Review

- Telegram delivery confirmed: yes / no / unknown
- DB sent_at:
- DB telegram_message_id:
- Telegram screenshot/log reference:
- Duplicate-send risk: low / medium / high

## Decision

Choose one:

- [ ] no action; keep evidence only
- [ ] keep stopped and mark M20 no-go
- [ ] mark batch failed manually after DB backup/evidence
- [ ] manually correct DB to sent after delivery is proven
- [ ] reschedule only after confirming no Telegram delivery happened
- [ ] defer to code change before any further send

Reason:

Operator:

Time:

Follow-up:

## M20 Impact

- [ ] M20 can continue because risk is resolved with evidence.
- [ ] M20 is no-go because risk remains unresolved.
"@

Write-TextFile (Join-Path $evidence "SENDER-RECOVERY-NOTE.md") $senderRecoveryNote

$dailyPilotLog = @"
# M46 Daily Pilot Log

Status: NOT STARTED

Use docs/m46-pilot-daily-evidence.md after M20 is go.

Fill one section per pilot local date. If the pilot stops early, mark remaining days as stopped and explain why.

## Day 1

- Date:
- Timezone:
- Operator:
- Planned batches:
- Sent batches:
- Opened batches or events:
- Review sessions started:
- Review answers:
- Failed/skipped batches:
- Carryover count:
- Backlog count:
- /today evidence:
- DB snapshot files:
- Telegram screenshot/log files:
- Stop conditions observed: none / list
- User feedback:
- Decision for next day: continue / pause / lower target / stop
- Follow-up:

## Day 2

- Date:
- Timezone:
- Operator:
- Planned batches:
- Sent batches:
- Opened batches or events:
- Review sessions started:
- Review answers:
- Failed/skipped batches:
- Carryover count:
- Backlog count:
- /today evidence:
- DB snapshot files:
- Telegram screenshot/log files:
- Stop conditions observed: none / list
- User feedback:
- Decision for next day: continue / pause / lower target / stop
- Follow-up:

## Day 3

- Date:
- Timezone:
- Operator:
- Planned batches:
- Sent batches:
- Opened batches or events:
- Review sessions started:
- Review answers:
- Failed/skipped batches:
- Carryover count:
- Backlog count:
- /today evidence:
- DB snapshot files:
- Telegram screenshot/log files:
- Stop conditions observed: none / list
- User feedback:
- Decision for next day: continue / pause / lower target / stop
- Follow-up:

## Day 4

- Date:
- Timezone:
- Operator:
- Planned batches:
- Sent batches:
- Opened batches or events:
- Review sessions started:
- Review answers:
- Failed/skipped batches:
- Carryover count:
- Backlog count:
- /today evidence:
- DB snapshot files:
- Telegram screenshot/log files:
- Stop conditions observed: none / list
- User feedback:
- Decision for next day: continue / pause / lower target / stop
- Follow-up:

## Day 5

- Date:
- Timezone:
- Operator:
- Planned batches:
- Sent batches:
- Opened batches or events:
- Review sessions started:
- Review answers:
- Failed/skipped batches:
- Carryover count:
- Backlog count:
- /today evidence:
- DB snapshot files:
- Telegram screenshot/log files:
- Stop conditions observed: none / list
- User feedback:
- Decision for next day: continue / pause / lower target / stop
- Follow-up:

## Day 6

- Date:
- Timezone:
- Operator:
- Planned batches:
- Sent batches:
- Opened batches or events:
- Review sessions started:
- Review answers:
- Failed/skipped batches:
- Carryover count:
- Backlog count:
- /today evidence:
- DB snapshot files:
- Telegram screenshot/log files:
- Stop conditions observed: none / list
- User feedback:
- Decision for next day: continue / pause / lower target / stop
- Follow-up:

## Day 7

- Date:
- Timezone:
- Operator:
- Planned batches:
- Sent batches:
- Opened batches or events:
- Review sessions started:
- Review answers:
- Failed/skipped batches:
- Carryover count:
- Backlog count:
- /today evidence:
- DB snapshot files:
- Telegram screenshot/log files:
- Stop conditions observed: none / list
- User feedback:
- Decision for next day: continue / pause / lower target / stop
- Follow-up:
"@

Write-TextFile (Join-Path $evidence "M46-DAILY-PILOT-LOG.md") $dailyPilotLog

$finalMetrics = @"
# M46 Final Metrics

Status: NOT STARTED

Use docs/m46-pilot-daily-evidence.md after the 7-day pilot.

## Inputs

- Evidence folder:
- Commit:
- Pilot date range:
- Timezone:
- Operator:
- M21 metric files:
- Daily pilot log:
- Final user feedback:

## M20 Minimum Metrics

- Active days:
- Delivery reliability:
- Opened proxy:
- Review start rate:
- Review answer completion:
- Duplicate send count:
- Duplicate answer count:
- Allowed-window violations:
- Max-pings violations:
- Final backlog ratio:
- Backlog increase days:

## M6 Completion Criteria

- [ ] Exposure messages received on at least 4 of 7 days.
- [ ] Sends outside allowed window: 0.
- [ ] Duplicate Telegram messages for same batch: 0.
- [ ] Max pings/day violations: 0.
- [ ] Review recorded only after explicit user action.
- [ ] Carryover/backlog does not grow for three consecutive active days.
- [ ] Final backlog is no more than initial backlog plus one daily target.
- [ ] Maximum backlog is no more than twice the daily target.

## Stop Conditions

- Stop conditions triggered: yes / no
- If yes, linked M44/M45 evidence:

## Final User Feedback

- What felt useful:
- What felt annoying or pressuring:
- Review optionality felt clear: yes / no
- Continue / revise / stop preference:

## Final Decision

- Decision: continue / revise / stop
- Reason:
- Required product changes:
- Required technical changes:
"@

Write-TextFile (Join-Path $evidence "M46-FINAL-METRICS.md") $finalMetrics

$operatorMatrix = @"
# M42 Operator Matrix

Status: NOT REVIEWED

Use this after M37 evidence audit passes and before finalizing M20.

Source template: docs/m42-pre-m20-operator-decision-matrix.md

## Inputs

- Evidence folder path:
- Commit hash:
- Runtime machine:
- Database target:
- Telegram sandbox bot:
- Pilot user:
- Operator:
- Review date/timezone:

## Required Inputs

- [ ] M37 audit output has no required failures.
- [ ] M18 smoke evidence exists.
- [ ] Telegram smoke screenshots or redacted logs exist.
- [ ] 38-exposure-once.txt exists from the intended runtime.
- [ ] 39-exposure-callback-smoke evidence shows read/opened callback behavior.
- [ ] 40-review-callback-smoke evidence shows review CTA, answer, duplicate/stale, and wrong-user callback behavior.
- [ ] exposure-callback audit output has no required failures.
- [ ] DATA-NOTICE.md is filled.
- [ ] M20-DECISION.md is drafted.
- [ ] Sender state diagnostic output exists.
- [ ] SENDER-RECOVERY-NOTE.md is filled if sender risk was observed.
- [ ] SQL snapshots exist for users, settings, vocabulary, batches, events, reviews, and daily state.

## Immediate No-Go

Mark M20 as no-go if any item is checked:

- [ ] M37 has required failures.
- [ ] npm run preflight did not report ok true.
- [ ] Build, tests, Prisma validation, generation, or migration failed.
- [ ] Evidence was not collected from the intended commit, database, or sandbox bot.
- [ ] The pilot user has not received the data notice.
- [ ] Telegram send succeeded but DB send status or message id was not recorded.
- [ ] Duplicate send risk is unexplained.
- [ ] Duplicate callback or duplicate review answer risk is unexplained.
- [ ] Callback smoke files 39 and 40 are missing, stale, or from the wrong bot/user/database.
- [ ] 38-exposure-once.txt or exposure-callback audit output is missing.
- [ ] Exposure read/opened state cannot be reconciled with exposure_events.
- [ ] Review CTA, review answer, duplicate/stale, or wrong-user callback behavior is untested.
- [ ] /pause does not prevent later sends.
- [ ] /today cannot be reconciled with DB rows.
- [ ] Operator cannot stop sends and pause the user within 10 minutes.
- [ ] Recurring scheduling is required for the pilot.

## Area Review

| Area | Rating | Notes |
| --- | --- | --- |
| Runtime | pass / caution / no-go | |
| Telegram commands | pass / caution / no-go | |
| Planning | pass / caution / no-go | |
| Sending | pass / caution / no-go | |
| Callbacks | pass / caution / no-go | Inspect 39-exposure-callback-smoke, 40-review-callback-smoke, exposure_events, review_sessions, and review_answers |
| Daily state | pass / caution / no-go | |
| Consent | pass / caution / no-go | |
| Operator control | pass / caution / no-go | See STOP-DRILL.md |

## Risk Rating

- [ ] Green: all pass; no caution items affect pilot safety.
- [ ] Yellow: only documented caution items remain; pilot may proceed manually with added monitoring.
- [ ] Red: any immediate no-go or unresolved safety/data risk.

## Required Operator Notes

- Top reason to go or no-go:
- Known limitations accepted for pilot:
- Manual monitoring required during pilot:
- Stop trigger most likely to occur:
- Evidence gaps intentionally accepted:
- Evidence gaps not accepted:

## Final Recommendation

Decision to carry into M20:

- [ ] go
- [ ] no-go

Reason:

Required follow-up before M6 pilot runbook:
"@

Write-TextFile (Join-Path $evidence "M42-OPERATOR-MATRIX.md") $operatorMatrix

$decisionRecord = @"
# M20 Go/No-Go Decision

Status: NOT DECIDED

## Before Pilot

- Gate owner:
- Date:
- Commit:
- Evidence folder:
- Decision: go / no-go
- Reason:

## Required Checks

- [ ] M18 smoke checklist has dated evidence.
- [ ] M37 audit has no required failures.
- [ ] M42 operator matrix is completed.
- [ ] STOP-DRILL.md confirms operator stop control.
- [ ] Runtime preflight reports ok true.
- [ ] Telegram command smoke evidence exists.
- [ ] 38-exposure-once.txt exists and was reviewed.
- [ ] 39-exposure-callback-smoke evidence exists and was reviewed.
- [ ] 40-review-callback-smoke evidence exists and was reviewed.
- [ ] exposure-callback audit output has no required failures.
- [ ] Sender state diagnostic was reviewed before send.
- [ ] Duplicate-send checks are zero.
- [ ] Callback ownership checks cover read/opened, review CTA, answer, duplicate/stale, and wrong-user behavior.
- [ ] Data notice was sent before first real send.
- [ ] Stop procedure is confirmed.

## No-Go Items

Record any M20 no-go criteria that are true:

- None recorded yet.

## After Pilot

- Date:
- Decision: continue / revise / stop
- Reason:
- Top product learning:
- Top technical risk:
"@

Write-TextFile (Join-Path $evidence "M20-DECISION.md") $decisionRecord

if (!$SkipDiagnostics) {
  $staticAudit = Join-Path "scripts" "static-contract-audit.ps1"
  if (Test-Path -LiteralPath $staticAudit) {
    $staticTextExitCode = Invoke-Capture (Join-Path $evidence "00-static-contract-audit.txt") {
      powershell -NoProfile -ExecutionPolicy Bypass -File $staticAudit
    }
    $staticJsonExitCode = Invoke-Capture (Join-Path $evidence "00-static-contract-audit.json") {
      powershell -NoProfile -ExecutionPolicy Bypass -File $staticAudit -Json
    }
    Write-TextFile (Join-Path $evidence "00-static-contract-audit-exit-codes.txt") "text=$staticTextExitCode`njson=$staticJsonExitCode"
  } else {
    Write-TextFile (Join-Path $evidence "00-static-contract-audit.txt") "scripts/static-contract-audit.ps1 not found."
    Write-TextFile (Join-Path $evidence "00-static-contract-audit.json") '{"ok":false,"error":"scripts/static-contract-audit.ps1 not found"}'
    Write-TextFile (Join-Path $evidence "00-static-contract-audit-exit-codes.txt") "text=missing`njson=missing"
  }

  $precheck = Join-Path "scripts" "runtime-evidence-precheck.ps1"
  $precheckJsonPath = Join-Path $evidence "00-runtime-evidence-precheck.json"
  if (Test-Path -LiteralPath $precheck) {
    $precheckTextExitCode = Invoke-Capture (Join-Path $evidence "00-runtime-evidence-precheck.txt") {
      powershell -NoProfile -ExecutionPolicy Bypass -File $precheck
    }
    $precheckJsonExitCode = Invoke-Capture $precheckJsonPath {
      powershell -NoProfile -ExecutionPolicy Bypass -File $precheck -Json
    }
    Write-TextFile (Join-Path $evidence "00-runtime-evidence-precheck-exit-codes.txt") "text=$precheckTextExitCode`njson=$precheckJsonExitCode"
  } else {
    Write-TextFile (Join-Path $evidence "00-runtime-evidence-precheck.txt") "scripts/runtime-evidence-precheck.ps1 not found."
    Write-TextFile $precheckJsonPath '{"ok":false,"error":"scripts/runtime-evidence-precheck.ps1 not found"}'
    Write-TextFile (Join-Path $evidence "00-runtime-evidence-precheck-exit-codes.txt") "text=missing`njson=missing"
  }
    Write-PrecheckBlockerCard $evidence $precheckJsonPath $precheckTextExitCode $precheckJsonExitCode

  $diagnostics = Join-Path "scripts" "preflight-diagnostics.ps1"
  if (Test-Path -LiteralPath $diagnostics) {
    $textExitCode = Invoke-Capture (Join-Path $evidence "00-preflight-diagnostics.txt") {
      powershell -NoProfile -ExecutionPolicy Bypass -File $diagnostics
    }
    $jsonExitCode = Invoke-Capture (Join-Path $evidence "00-preflight-diagnostics.json") {
      powershell -NoProfile -ExecutionPolicy Bypass -File $diagnostics -Json
    }
    Write-TextFile (Join-Path $evidence "00-preflight-diagnostics-exit-codes.txt") "text=$textExitCode`njson=$jsonExitCode"
  } else {
    Write-TextFile (Join-Path $evidence "00-preflight-diagnostics.txt") "scripts/preflight-diagnostics.ps1 not found."
  }
}

Write-Host "Created evidence run: $evidence"
Write-Host "Next: open $evidence\NEXT-STEPS.md and follow the local operator card."
