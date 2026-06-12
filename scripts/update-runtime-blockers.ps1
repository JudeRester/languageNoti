param(
  [Parameter(Mandatory = $true)]
  [string]$EvidencePath,
  [string]$EnvPath = ".env"
)

$ErrorActionPreference = "Stop"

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

function Write-PrecheckBlockerCard {
  param(
    [string]$TargetEvidencePath,
    [string]$PrecheckJsonPath,
    [int]$PrecheckTextExitCode,
    [int]$PrecheckJsonExitCode
  )

  $cardPath = Join-Path $TargetEvidencePath "RUNTIME-BLOCKERS.md"
  if (!(Test-Path -LiteralPath $PrecheckJsonPath)) {
    $missingLines = @(
      "# Runtime Blockers",
      "",
      "Status: NOT PASSED",
      "",
      '`00-runtime-evidence-precheck.json` was not found.',
      "",
      "Do not treat this evidence folder as runtime-ready.",
      "",
      "Refresh command:",
      "",
      '```powershell',
      "powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\update-runtime-blockers.ps1 -EvidencePath `"$TargetEvidencePath`"",
      '```'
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
      "Do not treat this evidence folder as runtime-ready.",
      "",
      "Refresh command:",
      "",
      '```powershell',
      "powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\update-runtime-blockers.ps1 -EvidencePath `"$TargetEvidencePath`"",
      '```'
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
  $lines.Add("powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\update-runtime-blockers.ps1 -EvidencePath `"$TargetEvidencePath`" -EnvPath `"$EnvPath`"")
  $lines.Add('```')
  $lines.Add("")
  $lines.Add("## Next Valid Command")
  $lines.Add("")
  if ($requiredFailures.Count -eq 0) {
    $lines.Add("Precheck has no required failures. Continue with runtime capture:")
    $lines.Add("")
    $lines.Add('```powershell')
    $lines.Add("powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath `"$TargetEvidencePath`" -Redact")
    $lines.Add('```')
  } else {
    $lines.Add("Do not run runtime capture yet. Fix required failures, then refresh this card.")
  }

  Write-TextFile $cardPath ($lines -join [Environment]::NewLine)
}

if (!(Test-Path -LiteralPath $EvidencePath)) {
  throw "EvidencePath does not exist: $EvidencePath"
}

$resolvedEvidencePath = (Resolve-Path -LiteralPath $EvidencePath).Path
$precheckScript = Join-Path "scripts" "runtime-evidence-precheck.ps1"
if (!(Test-Path -LiteralPath $precheckScript)) {
  throw "Missing $precheckScript"
}

$textExitCode = Invoke-Capture (Join-Path $resolvedEvidencePath "00-runtime-evidence-precheck.txt") {
  powershell -NoProfile -ExecutionPolicy Bypass -File $precheckScript -EnvPath $EnvPath
}
$jsonExitCode = Invoke-Capture (Join-Path $resolvedEvidencePath "00-runtime-evidence-precheck.json") {
  powershell -NoProfile -ExecutionPolicy Bypass -File $precheckScript -EnvPath $EnvPath -Json
}
Write-TextFile (Join-Path $resolvedEvidencePath "00-runtime-evidence-precheck-exit-codes.txt") "text=$textExitCode`njson=$jsonExitCode"

Write-PrecheckBlockerCard $resolvedEvidencePath (Join-Path $resolvedEvidencePath "00-runtime-evidence-precheck.json") $textExitCode $jsonExitCode

if ($jsonExitCode -ne 0) {
  exit $jsonExitCode
}
