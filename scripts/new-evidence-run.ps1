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

1. Run M23 local runtime bootstrap.
2. Capture M21 runtime command output and SQL snapshots.
3. Complete M18 smoke checklist.
4. Apply M20 pilot go/no-go gate.
5. If approved, collect M6 7-day pilot evidence.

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
- docs/m18-mvp-smoke-checklist.md
- docs/m20-pilot-readiness-gate.md
- docs/m6-pilot-runbook.md
- Projects/Telegram SRS Bot/Verification Gates.md
"@

Write-TextFile (Join-Path $evidence "README.md") $manifest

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
- [ ] M18 smoke evidence complete
- [ ] M20 go/no-go decision recorded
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
- [ ] Runtime preflight reports ok true.
- [ ] Telegram command smoke evidence exists.
- [ ] Sender state diagnostic was reviewed before send.
- [ ] Duplicate-send checks are zero.
- [ ] Callback ownership checks are covered.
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
Write-Host "Next: follow docs/m21-runtime-evidence-queries.md and save command output into this folder."
