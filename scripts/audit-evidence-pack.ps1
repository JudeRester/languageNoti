param(
  [string]$EvidencePath = "",
  [string]$Profile = "",
  [switch]$ListProfiles,
  [switch]$RequireSend,
  [switch]$RequireExposureOnce,
  [switch]$RequireTelegramSmoke,
  [switch]$RequireCallbackSmoke,
  [switch]$RequireDbEvidence,
  [switch]$RequirePilotDecision,
  [switch]$RequireDataNotice,
  [switch]$RequireDecisionMatrix,
  [switch]$RequireStopDrill,
  [switch]$RequireSenderRecoveryNote,
  [switch]$RequireDailyPilotLog,
  [switch]$RequireFinalMetrics,
  [switch]$RequirePilotMetrics,
  [switch]$RequireRuntimePrecheckGate,
  [switch]$AllowSkipInstall,
  [switch]$WarnOnly,
  [switch]$Json,
  [switch]$Strict
)

$ErrorActionPreference = "Stop"

function New-Check {
  param(
    [string]$Name,
    [string]$Status,
    [string]$Detail,
    [bool]$Required = $true
  )

  [pscustomobject]@{
    name = $Name
    status = $Status
    ok = ($Status -eq "pass")
    required = $Required
    detail = $Detail
  }
}

function New-NextAction {
  param(
    [string]$Check,
    [string]$Action,
    [string]$Reference
  )

  [pscustomobject]@{
    check = $Check
    action = $Action
    reference = $Reference
  }
}

function Get-NextActionForFailure {
  param($Check)

  switch -Regex ($Check.name) {
    "^commit metadata$|^git status metadata$|^git diff metadata$|^evidence README$" {
      return New-NextAction $Check.name "Recreate the evidence folder with scripts/new-evidence-run.ps1 from the tested commit." "NEXT-RUNTIME-STEPS.md"
    }
    "^npm install$" {
      return New-NextAction $Check.name "Run npm install on the real runtime machine and capture 01-npm-install.txt." "docs/m36-runtime-evidence-capture.md"
    }
    "^prisma validate$" {
      return New-NextAction $Check.name "Run npm run prisma:validate and capture 02-prisma-validate.txt." "docs/m21-runtime-evidence-queries.md"
    }
    "^prisma generate$" {
      return New-NextAction $Check.name "Run npm run prisma:generate and capture 03-prisma-generate.txt." "docs/m21-runtime-evidence-queries.md"
    }
    "^prisma migrate deploy$" {
      return New-NextAction $Check.name "Run npm run prisma:migrate:deploy against the intended PostgreSQL database and capture 04-prisma-migrate-deploy.txt." "docs/m21-runtime-evidence-queries.md"
    }
    "^preflight$|^preflight ok$" {
      return New-NextAction $Check.name "Run npm run preflight after migrations; fix any app, token, database, model, or migration failure until 05-preflight.txt reports ok=true." "docs/m21-runtime-evidence-queries.md"
    }
    "^build$" {
      return New-NextAction $Check.name "Run npm run build and capture 06-build.txt." "docs/m36-runtime-evidence-capture.md"
    }
    "^test$" {
      return New-NextAction $Check.name "Run npm test and capture 07-test.txt." "docs/m36-runtime-evidence-capture.md"
    }
    "^runtime manifest required steps$" {
      return New-NextAction $Check.name "Re-run scripts/capture-runtime-evidence.ps1 from a clean worktree with the required capture options, including -IncludeSend and/or -IncludeExposureOnce when those audit requirements are enabled, until runtime-capture-manifest.json contains matching non-skipped exitCode 0 step records for every required output. Do not manually backfill evidence files or manifest entries." "docs/m82-exposure-once-manifest-audit.md"
    }
    "^runtime manifest commit$" {
      return New-NextAction $Check.name "Recreate the evidence folder or re-run scripts/capture-runtime-evidence.ps1 from the same clean commit recorded in commit.txt; do not mix manifests or command files across commits." "docs/m85-runtime-manifest-provenance.md"
    }
    "^runtime manifest evidence path$" {
      return New-NextAction $Check.name "Re-run scripts/capture-runtime-evidence.ps1 with the exact evidence folder passed to this audit; do not copy runtime-capture-manifest.json between evidence folders." "docs/m85-runtime-manifest-provenance.md"
    }
    "^runtime manifest" {
      return New-NextAction $Check.name "Re-run scripts/capture-runtime-evidence.ps1 from a clean worktree; do not treat dry-run, dirty, stopped, or failed manifests as passing evidence." "docs/m36-runtime-evidence-capture.md"
    }
    "^send manifest flag$" {
      return New-NextAction $Check.name "Re-run scripts/capture-runtime-evidence.ps1 with -IncludeSend -FailOnSenderRisk so runtime-capture-manifest.json records send evidence." "docs/m36-runtime-evidence-capture.md"
    }
    "^exposure once manifest flag$" {
      return New-NextAction $Check.name "Re-run scripts/capture-runtime-evidence.ps1 with -IncludeExposureOnce so runtime-capture-manifest.json records exposure:once evidence." "docs/m82-exposure-once-manifest-audit.md"
    }
    "^runtime evidence precheck summary$|^runtime blocker card$|^runtime blocker status$" {
      return New-NextAction $Check.name "Run scripts/update-runtime-blockers.ps1 for this evidence folder until RUNTIME-BLOCKERS.md says PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED." "docs/m64-runtime-blocker-card.md"
    }
    "^plan once$|^sender state before send$|^send once$" {
      return New-NextAction $Check.name "Collect send-path evidence with plan:once, sender-state diagnostic, and send:once; prefer capture-runtime-evidence.ps1 -IncludeSend -FailOnSenderRisk." "NEXT-RUNTIME-STEPS.md"
    }
    "^exposure once$" {
      return New-NextAction $Check.name "Collect exposure:once evidence and Telegram callback smoke before using the exposure-callback profile." "docs/m21-runtime-evidence-queries.md"
    }
    "^unrecorded send outcome$|^unrecorded exposure once outcome$" {
      return New-NextAction $Check.name "Stop sending, inspect DB and Telegram evidence, and fill sender recovery evidence before retrying." "docs/m45-sender-recovery-note.md"
    }
    "^telegram " {
      return New-NextAction $Check.name "Attach redacted Telegram sandbox screenshots or logs for the required command/callback smoke path." "docs/m18-mvp-smoke-checklist.md"
    }
    "^callback " {
      return New-NextAction $Check.name "Attach redacted Telegram sandbox screenshots or logs for exposure read/review CTA and review answer callback smoke." "docs/m18-mvp-smoke-checklist.md"
    }
    "^db " {
      return New-NextAction $Check.name "Collect the matching M21 SQL snapshot or duplicate-check output from the intended PostgreSQL database." "docs/m21-runtime-evidence-queries.md"
    }
    "^pilot decision record$" {
      return New-NextAction $Check.name "Fill M20-DECISION.md only after runtime, Telegram, M42, data notice, and stop-drill evidence are ready." "docs/m20-pilot-readiness-gate.md"
    }
    "^data notice evidence$" {
      return New-NextAction $Check.name "Fill DATA-NOTICE.md or attach proof that the pilot user received the data notice." "docs/m20-pilot-readiness-gate.md"
    }
    "^operator decision matrix$" {
      return New-NextAction $Check.name "Fill M42-OPERATOR-MATRIX.md with no unresolved no-go item before final M20 review." "docs/m42-pre-m20-operator-decision-matrix.md"
    }
    "^operator stop drill$" {
      return New-NextAction $Check.name "Dry-review or execute STOP-DRILL.md so the operator can pause sends within the required window." "docs/m44-operator-stop-drill.md"
    }
    "^sender recovery note$" {
      return New-NextAction $Check.name "Fill SENDER-RECOVERY-NOTE.md for stale sending, failed, blocked, rate-limited, network, unknown, or duplicate-send risk." "docs/m45-sender-recovery-note.md"
    }
    "^daily pilot log$" {
      return New-NextAction $Check.name "Fill M46-DAILY-PILOT-LOG.md during the 7-day pilot after M20 go." "docs/m46-pilot-daily-evidence.md"
    }
    "^final pilot metrics$" {
      return New-NextAction $Check.name "Fill M46-FINAL-METRICS.md after the 7-day pilot." "docs/m46-pilot-daily-evidence.md"
    }
    "^pilot metric " {
      return New-NextAction $Check.name "Collect the matching M21 pilot metric query output after the 7-day pilot." "docs/m21-runtime-evidence-queries.md"
    }
    "^evidence checklist$" {
      return New-NextAction $Check.name "Complete or deliberately leave unchecked checklist items before using -Strict as a gate." "docs/m37-evidence-pack-audit.md"
    }
    default {
      return New-NextAction $Check.name "Open the evidence folder NEXT-STEPS.md, fill the missing required artifact, then rerun this audit." "docs/m37-evidence-pack-audit.md"
    }
  }
}

function Get-NextActions {
  param($Failures)

  $actions = @()
  foreach ($failure in $Failures) {
    $action = Get-NextActionForFailure $failure
    if ($null -ne $action -and -not ($actions | Where-Object { $_.check -eq $action.check })) {
      $actions += $action
    }
  }

  return $actions
}

function Get-AuditProfiles {
  return @(
    [pscustomobject]@{
      name = "runtime-base"
      aliases = @("RuntimeBase")
      requiresSwitches = @("RequireRuntimePrecheckGate")
      when = "Baseline runtime evidence audit."
    },
    [pscustomobject]@{
      name = "pre-m42"
      aliases = @("PreM42")
      requiresSwitches = @("RequireRuntimePrecheckGate", "RequireSend", "RequireExposureOnce", "RequireTelegramSmoke", "RequireCallbackSmoke", "RequireDbEvidence", "RequireDataNotice", "RequireStopDrill")
      when = "After runtime/send/Telegram evidence and before M42 review."
    },
    [pscustomobject]@{
      name = "pre-m20"
      aliases = @("PreM20")
      requiresSwitches = @("RequireRuntimePrecheckGate", "RequireSend", "RequireExposureOnce", "RequireTelegramSmoke", "RequireCallbackSmoke", "RequireDbEvidence", "RequirePilotDecision", "RequireDataNotice", "RequireDecisionMatrix", "RequireStopDrill")
      when = "After M42 matrix and M20 decision are filled."
    },
    [pscustomobject]@{
      name = "db-evidence"
      aliases = @("DbEvidence", "DatabaseEvidence")
      requiresSwitches = @("RequireDbEvidence")
      when = "When checking M21 PostgreSQL snapshots and duplicate-check output."
    },
    [pscustomobject]@{
      name = "sender-risk"
      aliases = @("SenderRisk")
      requiresSwitches = @("RequireStopDrill", "RequireSenderRecoveryNote")
      when = "When stale sending, failed, blocked, rate-limited, network, unknown, or duplicate-send risk appears."
    },
    [pscustomobject]@{
      name = "pilot-daily"
      aliases = @("PilotDaily")
      requiresSwitches = @("RequireDailyPilotLog", "RequireFinalMetrics")
      when = "During or after the 7-day pilot to check M46 templates."
    },
    [pscustomobject]@{
      name = "post-pilot"
      aliases = @("PilotFinal")
      requiresSwitches = @("RequirePilotDecision", "RequireDailyPilotLog", "RequireFinalMetrics", "RequirePilotMetrics")
      when = "After the 7-day pilot before final pilot review."
    },
    [pscustomobject]@{
      name = "exposure-callback"
      aliases = @("ExposureCallback")
      requiresSwitches = @("RequireRuntimePrecheckGate", "RequireSend", "RequireExposureOnce", "RequireTelegramSmoke", "RequireCallbackSmoke")
      when = "Intermediate audit for exposure-once and callback evidence."
    }
  )
}

function Write-AuditProfiles {
  Write-Host "Available evidence audit profiles"
  Write-Host ""
  foreach ($profile in Get-AuditProfiles) {
    $requires = if ($profile.requiresSwitches.Count -eq 0) {
      "default checks only"
    } else {
      $profile.requiresSwitches -join ", "
    }
    Write-Host "- $($profile.name) (aliases: $($profile.aliases -join ', '))"
    Write-Host "  Requires: $requires"
    Write-Host "  Use when: $($profile.when)"
  }
  Write-Host ""
  Write-Host "Use: powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath <path> -Profile <name>"
}

function Enable-ProfileRequirement {
  param([string]$Name)

  switch ($Name) {
    "RequireSend" { $script:RequireSend = $true }
    "RequireExposureOnce" { $script:RequireExposureOnce = $true }
    "RequireTelegramSmoke" { $script:RequireTelegramSmoke = $true }
    "RequireCallbackSmoke" { $script:RequireCallbackSmoke = $true }
    "RequireDbEvidence" { $script:RequireDbEvidence = $true }
    "RequirePilotDecision" { $script:RequirePilotDecision = $true }
    "RequireDataNotice" { $script:RequireDataNotice = $true }
    "RequireDecisionMatrix" { $script:RequireDecisionMatrix = $true }
    "RequireStopDrill" { $script:RequireStopDrill = $true }
    "RequireSenderRecoveryNote" { $script:RequireSenderRecoveryNote = $true }
    "RequireDailyPilotLog" { $script:RequireDailyPilotLog = $true }
    "RequireFinalMetrics" { $script:RequireFinalMetrics = $true }
    "RequirePilotMetrics" { $script:RequirePilotMetrics = $true }
    "RequireRuntimePrecheckGate" { $script:RequireRuntimePrecheckGate = $true }
    default { throw "Unknown audit profile requirement: $Name" }
  }
}

function Enable-AuditProfile {
  param([string]$Name)

  if ($Name.Trim().Length -eq 0) {
    return
  }

  $profile = Get-AuditProfiles | Where-Object { $_.name -eq $Name -or $_.aliases -contains $Name } | Select-Object -First 1
  if ($null -eq $profile) {
    $validProfiles = (Get-AuditProfiles | Select-Object -ExpandProperty name) -join ", "
    throw "Unknown audit profile: $Name. Use one of: $validProfiles. Run with -ListProfiles for details."
  }

  foreach ($requirement in $profile.requiresSwitches) {
    Enable-ProfileRequirement $requirement
  }
}

function Test-File {
  param(
    [string]$Name,
    [string]$RelativePath,
    [bool]$Required = $true
  )

  $path = Join-Path $EvidencePath $RelativePath
  if (!(Test-Path -LiteralPath $path)) {
    return New-Check $Name "fail" "Missing $RelativePath" $Required
  }

  $item = Get-Item -LiteralPath $path
  if ($item.Length -eq 0) {
    return New-Check $Name "warn" "$RelativePath exists but is empty." $Required
  }

  return New-Check $Name "pass" "Found $RelativePath ($($item.Length) bytes)." $Required
}

function Read-JsonFile {
  param([string]$RelativePath)

  $path = Join-Path $EvidencePath $RelativePath
  if (!(Test-Path -LiteralPath $path)) {
    return $null
  }

  try {
    return Get-Content -LiteralPath $path -Raw | ConvertFrom-Json
  } catch {
    return $null
  }
}

function Read-TextFileTrimmed {
  param([string]$RelativePath)

  $path = Join-Path $EvidencePath $RelativePath
  if (!(Test-Path -LiteralPath $path)) {
    return ""
  }

  try {
    return (Get-Content -LiteralPath $path -Raw).Trim()
  } catch {
    return ""
  }
}

function Resolve-ComparablePath {
  param([string]$Path)

  if ([string]::IsNullOrWhiteSpace($Path)) {
    return ""
  }

  try {
    if (Test-Path -LiteralPath $Path) {
      return (Resolve-Path -LiteralPath $Path).Path.TrimEnd([char[]]@("\", "/"))
    }
    return ([System.IO.Path]::GetFullPath($Path)).TrimEnd([char[]]@("\", "/"))
  } catch {
    return $Path.TrimEnd([char[]]@("\", "/"))
  }
}

function Test-Manifest {
  $manifest = Read-JsonFile "runtime-capture-manifest.json"
  if ($null -eq $manifest) {
    return @(
      (New-Check "runtime manifest" "fail" "runtime-capture-manifest.json is missing or invalid.")
    )
  }

  $checks = @()
  $manifestPath = [string]$manifest.evidencePath
  if ([string]::IsNullOrWhiteSpace($manifestPath)) {
    $checks += New-Check "runtime manifest evidence path" "fail" "Manifest does not record evidencePath."
  } else {
    $expectedPath = Resolve-ComparablePath $EvidencePath
    $actualPath = Resolve-ComparablePath $manifestPath
    if ($expectedPath -eq $actualPath) {
      $checks += New-Check "runtime manifest evidence path" "pass" "Manifest evidencePath matches the audited folder."
    } else {
      $checks += New-Check "runtime manifest evidence path" "fail" "Manifest evidencePath '$manifestPath' does not match audited folder '$EvidencePath'."
    }
  }

  $commitText = Read-TextFileTrimmed "commit.txt"
  $manifestCommit = [string]$manifest.commit
  if ([string]::IsNullOrWhiteSpace($manifestCommit)) {
    $manifestCommit = [string]$manifest.gitCommitAtStart
  }
  $commitPattern = "^[0-9a-fA-F]{40}$"
  if ([string]::IsNullOrWhiteSpace($manifestCommit)) {
    $checks += New-Check "runtime manifest commit" "fail" "Manifest does not record commit."
  } elseif ($manifestCommit -notmatch $commitPattern) {
    $checks += New-Check "runtime manifest commit" "fail" "Manifest commit is not a full git commit hash: $manifestCommit"
  } elseif ($commitText -notmatch $commitPattern) {
    $checks += New-Check "runtime manifest commit" "fail" "commit.txt is missing or is not a full git commit hash."
  } elseif ($manifestCommit.ToLowerInvariant() -eq $commitText.ToLowerInvariant()) {
    $checks += New-Check "runtime manifest commit" "pass" "Manifest commit matches commit.txt."
  } else {
    $checks += New-Check "runtime manifest commit" "fail" "Manifest commit $manifestCommit does not match commit.txt $commitText."
  }

  if ($manifest.dryRun -eq $true) {
    $checks += New-Check "runtime manifest dry run" "fail" "Manifest was produced by -DryRun and is not runtime evidence."
  }

  if ($manifest.stoppedByFailure -eq $true) {
    $checks += New-Check "runtime manifest stopped by failure" "fail" "Capture stopped early: $($manifest.failureMessage)"
  }

  if ($manifest.worktreeDirty -eq $true) {
    $checks += New-Check "runtime manifest worktree dirty" "fail" "Capture started with uncommitted worktree changes."
  }

  $failedSteps = @($manifest.steps | Where-Object { $null -ne $_.exitCode -and $_.exitCode -ne 0 })
  $skippedSteps = @($manifest.steps | Where-Object { $_.skipped -eq $true })

  if ($failedSteps.Count -eq 0 -and $skippedSteps.Count -eq 0) {
    $checks += New-Check "runtime manifest steps" "pass" "All captured steps exited 0."
  } elseif ($failedSteps.Count -gt 0) {
    $names = ($failedSteps | ForEach-Object { "$($_.step)=$($_.exitCode)" }) -join ", "
    $checks += New-Check "runtime manifest steps" "fail" "Failed steps: $names"
  } else {
    $names = ($skippedSteps | ForEach-Object { $_.step }) -join ", "
    $checks += New-Check "runtime manifest steps" "warn" "Dry-run or skipped steps: $names"
  }

  $requiredSteps = @()
  if (!$AllowSkipInstall) {
    $requiredSteps += [pscustomobject]@{ step = "npm install"; output = "01-npm-install.txt" }
  }
  $requiredSteps += @(
    [pscustomobject]@{ step = "prisma validate"; output = "02-prisma-validate.txt" },
    [pscustomobject]@{ step = "prisma generate"; output = "03-prisma-generate.txt" },
    [pscustomobject]@{ step = "prisma migrate deploy"; output = "04-prisma-migrate-deploy.txt" },
    [pscustomobject]@{ step = "preflight"; output = "05-preflight.txt" },
    [pscustomobject]@{ step = "build"; output = "06-build.txt" },
    [pscustomobject]@{ step = "test"; output = "07-test.txt" }
  )
  if ($RequireSend) {
    $requiredSteps += @(
      [pscustomobject]@{ step = "plan once"; output = "11-plan-once.txt" },
      [pscustomobject]@{ step = "sender state before send"; output = "12-sender-state-before-send.txt" },
      [pscustomobject]@{ step = "send once"; output = "13-send-once.txt" }
    )
  }
  if ($RequireExposureOnce) {
    $requiredSteps += [pscustomobject]@{ step = "exposure once"; output = "38-exposure-once.txt" }
  }

  $missingRequiredSteps = @()
  foreach ($requiredStep in $requiredSteps) {
    $match = @($manifest.steps | Where-Object { $_.step -eq $requiredStep.step -and $_.output -eq $requiredStep.output })
    if ($match.Count -eq 0) {
      $missingRequiredSteps += "$($requiredStep.step) -> $($requiredStep.output)"
      continue
    }

    $badMatch = @($match | Where-Object { $_.skipped -eq $true -or $null -eq $_.exitCode -or $_.exitCode -ne 0 })
    if ($badMatch.Count -gt 0) {
      $missingRequiredSteps += "$($requiredStep.step) -> $($requiredStep.output)"
    }
  }
  if ($missingRequiredSteps.Count -eq 0) {
    $checks += New-Check "runtime manifest required steps" "pass" "Manifest contains all required captured steps."
  } else {
    $names = $missingRequiredSteps -join ", "
    $checks += New-Check "runtime manifest required steps" "fail" "Missing, skipped, failed, or mismatched required manifest steps: $names"
  }

  if ($manifest.includeSend -eq $true) {
    $checks += New-Check "send manifest flag" "pass" "Manifest includes send steps." $false
  } else {
    $status = if ($RequireSend) { "fail" } else { "warn" }
    $checks += New-Check "send manifest flag" $status "Manifest does not include send steps." $RequireSend
  }

  if ($manifest.includeExposureOnce -eq $true) {
    $checks += New-Check "exposure once manifest flag" "pass" "Manifest includes exposure:once steps." $false
  } else {
    $status = if ($RequireExposureOnce) { "fail" } else { "warn" }
    $checks += New-Check "exposure once manifest flag" $status "Manifest does not include exposure:once steps." $RequireExposureOnce
  }

  return $checks
}

function Test-PrecheckSummary {
  param([bool]$RequiredGate = $false)

  $precheck = Read-JsonFile "00-runtime-evidence-precheck.json"
  if ($null -eq $precheck) {
    $status = if ($RequiredGate) { "fail" } else { "warn" }
    return @(
      (New-Check "runtime evidence precheck summary" $status "00-runtime-evidence-precheck.json is missing or invalid." $RequiredGate)
    )
  }

  $requiredFailures = 0
  if ($null -ne $precheck.requiredFailures) {
    $requiredFailures = [int]$precheck.requiredFailures
  }

  $warnings = 0
  if ($null -ne $precheck.warnings) {
    $warnings = [int]$precheck.warnings
  }

  if ($precheck.ok -eq $true -and $requiredFailures -eq 0) {
    return @(
      (New-Check "runtime evidence precheck summary" "pass" "Precheck reported ok=true; warnings=$warnings." $RequiredGate)
    )
  }

  $failureNames = @()
  if ($null -ne $precheck.checks) {
    $failureNames = @($precheck.checks | Where-Object { $_.required -eq $true -and $_.ok -ne $true } | Select-Object -First 5 -ExpandProperty name)
  }

  $failureDetail = if ($failureNames.Count -gt 0) {
    " First required failures: $($failureNames -join ', ')."
  } else {
    ""
  }

  $status = if ($RequiredGate) { "fail" } else { "warn" }
  return @(
    (New-Check "runtime evidence precheck summary" $status "Precheck did not pass: requiredFailures=$requiredFailures; warnings=$warnings.$failureDetail" $RequiredGate)
  )
}

function Test-RuntimeBlockerCardStatus {
  param([bool]$RequiredGate = $false)

  $path = Join-Path $EvidencePath "RUNTIME-BLOCKERS.md"
  if (!(Test-Path -LiteralPath $path)) {
    $status = if ($RequiredGate) { "fail" } else { "warn" }
    return New-Check "runtime blocker status" $status "RUNTIME-BLOCKERS.md is missing." $RequiredGate
  }

  $content = Get-Content -LiteralPath $path -Raw
  if ($content -match "Status:\s+PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED") {
    return New-Check "runtime blocker status" "pass" "RUNTIME-BLOCKERS.md has the precheck-passed status." $RequiredGate
  }

  $status = if ($RequiredGate) { "fail" } else { "warn" }
  return New-Check "runtime blocker status" $status "RUNTIME-BLOCKERS.md does not say PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED." $RequiredGate
}

function Test-StaticContractSummary {
  $staticContract = Read-JsonFile "00-static-contract-audit.json"
  if ($null -eq $staticContract) {
    return @(
      (New-Check "static contract audit summary" "warn" "00-static-contract-audit.json is missing or invalid." $false)
    )
  }

  $requiredFailures = 0
  if ($null -ne $staticContract.requiredFailures) {
    $requiredFailures = [int]$staticContract.requiredFailures
  }

  $warnings = 0
  if ($null -ne $staticContract.warnings) {
    $warnings = [int]$staticContract.warnings
  }

  if ($staticContract.ok -eq $true -and $requiredFailures -eq 0) {
    return @(
      (New-Check "static contract audit summary" "pass" "Static contract audit reported ok=true; warnings=$warnings." $false)
    )
  }

  $failureNames = @()
  if ($null -ne $staticContract.checks) {
    $failureNames = @($staticContract.checks | Where-Object { $_.required -eq $true -and $_.ok -ne $true } | Select-Object -First 5 -ExpandProperty name)
  }

  $failureDetail = if ($failureNames.Count -gt 0) {
    " First required failures: $($failureNames -join ', ')."
  } else {
    ""
  }

  return @(
    (New-Check "static contract audit summary" "warn" "Static contract audit did not pass: requiredFailures=$requiredFailures; warnings=$warnings.$failureDetail" $false)
  )
}

function Test-FileContains {
  param(
    [string]$Name,
    [string]$RelativePath,
    [string]$Pattern
  )

  $path = Join-Path $EvidencePath $RelativePath
  if (!(Test-Path -LiteralPath $path)) {
    return New-Check $Name "fail" "Missing $RelativePath"
  }

  $content = Get-Content -LiteralPath $path -Raw
  if ($content -match $Pattern) {
    return New-Check $Name "pass" "$RelativePath contains required pattern."
  }

  return New-Check $Name "fail" "$RelativePath does not contain required pattern: $Pattern"
}

function Test-FileDoesNotContain {
  param(
    [string]$Name,
    [string]$RelativePath,
    [string]$Pattern,
    [bool]$Required = $true
  )

  $path = Join-Path $EvidencePath $RelativePath
  if (!(Test-Path -LiteralPath $path)) {
    return New-Check $Name "warn" "Missing $RelativePath" $false
  }

  $content = Get-Content -LiteralPath $path -Raw
  if ($content -match $Pattern) {
    $status = if ($Required) { "fail" } else { "warn" }
    return New-Check $Name $status "$RelativePath contains blocked pattern: $Pattern" $Required
  }

  return New-Check $Name "pass" "$RelativePath does not contain blocked pattern."
}

function Test-Checklist {
  $path = Join-Path $EvidencePath "CHECKLIST.md"
  if (!(Test-Path -LiteralPath $path)) {
    return @(New-Check "evidence checklist" "warn" "CHECKLIST.md missing." $false)
  }

  $lines = Get-Content -LiteralPath $path
  $items = @($lines | Where-Object { $_ -match "^- \[[ xX]\]" })
  $unchecked = @($items | Where-Object { $_ -match "^- \[ \]" })

  if ($items.Count -eq 0) {
    return @(New-Check "evidence checklist" "warn" "No checklist items found." $false)
  }

  if ($unchecked.Count -eq 0) {
    return @(New-Check "evidence checklist" "pass" "All $($items.Count) checklist items are checked." $false)
  }

  $status = if ($Strict) { "fail" } else { "warn" }
  return @(New-Check "evidence checklist" $status "$($unchecked.Count) of $($items.Count) checklist items are unchecked." $Strict)
}

function Test-AnyFile {
  param(
    [string]$Name,
    [string[]]$Patterns,
    [bool]$Required
  )

  $matches = @()
  foreach ($pattern in $Patterns) {
    $matches += Get-ChildItem -LiteralPath $EvidencePath -Filter $pattern -File -ErrorAction SilentlyContinue
  }
  $matches = @($matches | Sort-Object FullName -Unique)

  if ($matches.Count -eq 0) {
    $status = if ($Required) { "fail" } else { "warn" }
    return New-Check $Name $status "No files found for patterns: $($Patterns -join ', ')" $Required
  }

  $emptyMatches = @($matches | Where-Object { $_.Length -eq 0 })
  if ($emptyMatches.Count -gt 0) {
    $status = if ($Required) { "fail" } else { "warn" }
    return New-Check $Name $status "Empty files found: $(($emptyMatches | Select-Object -ExpandProperty Name) -join ', ')" $Required
  }

  return New-Check $Name "pass" "Found: $(($matches | Select-Object -ExpandProperty Name) -join ', ')" $Required
}

if ($ListProfiles) {
  Write-AuditProfiles
  exit 0
}

if ($EvidencePath.Trim().Length -eq 0) {
  throw "EvidencePath is required unless -ListProfiles is used."
}

if (!(Test-Path -LiteralPath $EvidencePath)) {
  throw "EvidencePath not found: $EvidencePath"
}

Enable-AuditProfile $Profile
if ($Profile.Trim().Length -eq 0) {
  $RequireRuntimePrecheckGate = $true
}

$checks = @()
$checks += Test-File "commit metadata" "commit.txt"
$checks += Test-File "git status metadata" "git-status.txt"
$checks += Test-File "git diff metadata" "git-diff-stat.txt"
$checks += Test-File "evidence README" "README.md"
$checks += Test-File "evidence checklist" "CHECKLIST.md" $false
$checks += Test-File "static contract audit text" "00-static-contract-audit.txt" $false
$checks += Test-File "static contract audit json" "00-static-contract-audit.json" $false
$checks += Test-File "static contract audit exit codes" "00-static-contract-audit-exit-codes.txt" $false
$checks += Test-StaticContractSummary
$checks += Test-File "runtime evidence precheck text" "00-runtime-evidence-precheck.txt" $false
$checks += Test-File "runtime evidence precheck json" "00-runtime-evidence-precheck.json" $false
$checks += Test-File "runtime evidence precheck exit codes" "00-runtime-evidence-precheck-exit-codes.txt" $false
$checks += Test-PrecheckSummary $RequireRuntimePrecheckGate
$checks += Test-File "runtime blocker card" "RUNTIME-BLOCKERS.md" $RequireRuntimePrecheckGate
$checks += Test-RuntimeBlockerCardStatus $RequireRuntimePrecheckGate

$runtimeFiles = @(
  @("npm install", "01-npm-install.txt"),
  @("prisma validate", "02-prisma-validate.txt"),
  @("prisma generate", "03-prisma-generate.txt"),
  @("prisma migrate deploy", "04-prisma-migrate-deploy.txt"),
  @("preflight", "05-preflight.txt"),
  @("build", "06-build.txt"),
  @("test", "07-test.txt")
)

foreach ($file in $runtimeFiles) {
  if ($file[1] -eq "01-npm-install.txt" -and $AllowSkipInstall) {
    $checks += Test-File $file[0] $file[1] $false
    continue
  }
  $checks += Test-File $file[0] $file[1]
}

$checks += Test-Manifest
$checks += Test-FileContains "preflight ok" "05-preflight.txt" '"ok"\s*:\s*true'
$checks += Test-Checklist

if ($RequireSend) {
  $checks += Test-File "plan once" "11-plan-once.txt"
  $checks += Test-File "sender state before send" "12-sender-state-before-send.txt"
  $checks += Test-File "send once" "13-send-once.txt"
  $checks += Test-FileDoesNotContain "unrecorded send outcome" "13-send-once.txt" '("unrecordedCount"\s*:\s*[1-9]|"status"\s*:\s*"(sent_unrecorded|failed_unrecorded)")'
}

if ($RequireExposureOnce) {
  $checks += Test-File "exposure once" "38-exposure-once.txt"
  $checks += Test-FileDoesNotContain "unrecorded exposure once outcome" "38-exposure-once.txt" '("unrecordedCount"\s*:\s*[1-9]|"status"\s*:\s*"(sent_unrecorded|failed_unrecorded)")'
}

if ($RequireTelegramSmoke) {
  $checks += Test-AnyFile "telegram command smoke evidence" @("09-telegram-command-smoke.*", "09-*telegram*.*") $true
  $checks += Test-AnyFile "telegram settings/remove/pause evidence" @("10-telegram-settings-remove-pause.*", "10-*telegram*.*") $true
}

if ($RequireCallbackSmoke) {
  $checks += Test-AnyFile "callback exposure smoke evidence" @("39-exposure-callback-smoke.*", "39-*exposure*callback*.*", "39-*callback*exposure*.*") $true
  $checks += Test-AnyFile "callback review smoke evidence" @("40-review-callback-smoke.*", "40-*review*callback*.*", "40-*callback*review*.*") $true
}

if ($RequireDbEvidence) {
  $dbEvidenceFiles = @(
    @("db connect", "14-db-connect.txt"),
    @("db users", "15-users.txt"),
    @("db user settings", "16-user-settings.txt"),
    @("db vocabulary", "17-vocabulary.txt"),
    @("db daily state", "18-daily-state.txt"),
    @("db exposure batches", "19-exposure-batches.txt"),
    @("db exposure batch items", "20-exposure-batch-items.txt"),
    @("db duplicate batches", "21-duplicate-batches.txt"),
    @("db exposure events", "22-exposure-events.txt"),
    @("db sent batches", "23-sent-batches.txt"),
    @("db duplicate telegram message ids", "24-duplicate-telegram-message-ids.txt"),
    @("db window violations", "25-window-violations.txt"),
    @("db max pings violations", "26-max-pings-violations.txt"),
    @("db opened events", "27-opened-events.txt"),
    @("db review sessions", "28-review-sessions.txt"),
    @("db review items", "29-review-items.txt"),
    @("db review answers", "30-review-answers.txt"),
    @("db duplicate review answers", "31-duplicate-review-answers.txt"),
    @("db weak review answers", "32-weak-review-answers.txt"),
    @("db next plan items", "33-next-plan-items.txt")
  )

  foreach ($file in $dbEvidenceFiles) {
    $checks += Test-File $file[0] $file[1]
  }
}

if ($RequirePilotDecision) {
  $checks += Test-AnyFile "pilot decision record" @("M20-DECISION.md", "*decision*.md", "*decision*.txt", "*go-no-go*.md", "*go-no-go*.txt") $true
}

if ($RequireDataNotice) {
  $checks += Test-AnyFile "data notice evidence" @("DATA-NOTICE.md", "*data-notice*.md", "*data-notice*.txt", "*notice*.png") $true
}

if ($RequireDecisionMatrix) {
  $checks += Test-AnyFile "operator decision matrix" @("M42-OPERATOR-MATRIX.md", "*operator-matrix*.md", "*operator-matrix*.txt") $true
}

if ($RequireStopDrill) {
  $checks += Test-AnyFile "operator stop drill" @("STOP-DRILL.md", "*stop-drill*.md", "*stop-drill*.txt") $true
}

if ($RequireSenderRecoveryNote) {
  $checks += Test-AnyFile "sender recovery note" @("SENDER-RECOVERY-NOTE.md", "*sender-recovery-note*.md", "*sender-recovery-note*.txt", "*recovery-note*.md", "*recovery-note*.txt") $true
}

if ($RequireDailyPilotLog) {
  $checks += Test-AnyFile "daily pilot log" @("M46-DAILY-PILOT-LOG.md", "*daily-pilot-log*.md", "*pilot-log*.md") $true
}

if ($RequireFinalMetrics) {
  $checks += Test-AnyFile "final pilot metrics" @("M46-FINAL-METRICS.md", "*final-metrics*.md", "*pilot-metrics*.md") $true
}

if ($RequirePilotMetrics) {
  $pilotMetricFiles = @(
    @("pilot metric active days", "34-active-days.txt"),
    @("pilot metric delivery reliability", "35-delivery-reliability.txt"),
    @("pilot metric review completion", "36-review-completion.txt"),
    @("pilot metric backlog trend", "37-backlog-trend.txt")
  )

  foreach ($file in $pilotMetricFiles) {
    $checks += Test-File $file[0] $file[1]
  }
}

$failures = @($checks | Where-Object { $_.required -and $_.status -eq "fail" })
$warnings = @($checks | Where-Object { $_.status -eq "warn" })
$nextActions = @(Get-NextActions $failures)

$result = [pscustomobject]@{
  ok = ($failures.Count -eq 0)
  auditedAt = (Get-Date).ToString("o")
  evidencePath = $EvidencePath
  requiredFailures = $failures.Count
  warnings = $warnings.Count
  nextActions = $nextActions
  checks = $checks
}

if ($Json) {
  $result | ConvertTo-Json -Depth 5
} else {
  Write-Host "Evidence audit: $EvidencePath"
  Write-Host ""
  foreach ($check in $checks) {
    $marker = switch ($check.status) {
      "pass" { "OK" }
      "warn" { "WARN" }
      default { "FAIL" }
    }
    Write-Host ("[{0}] {1}: {2}" -f $marker, $check.name, $check.detail)
  }
  Write-Host ""
  if ($result.ok) {
    Write-Host "No required evidence failures found. Manual review may still be required."
  } else {
    Write-Host "Required evidence failures found. Do not treat this pack as gate-passing."
    if ($nextActions.Count -gt 0) {
      Write-Host ""
      Write-Host "Next actions for required failures:"
      foreach ($item in $nextActions) {
        Write-Host ("- {0}: {1} ({2})" -f $item.check, $item.action, $item.reference)
      }
    }
  }
}

if (!$result.ok -and !$WarnOnly) {
  exit 1
}
