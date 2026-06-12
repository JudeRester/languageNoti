param(
  [Parameter(Mandatory = $true)]
  [string]$EvidencePath,
  [string]$Profile = "",
  [switch]$RequireSend,
  [switch]$RequireExposureOnce,
  [switch]$RequireTelegramSmoke,
  [switch]$RequirePilotDecision,
  [switch]$RequireDataNotice,
  [switch]$RequireDecisionMatrix,
  [switch]$RequireStopDrill,
  [switch]$RequireSenderRecoveryNote,
  [switch]$RequireDailyPilotLog,
  [switch]$RequireFinalMetrics,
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

function Test-Manifest {
  $manifest = Read-JsonFile "runtime-capture-manifest.json"
  if ($null -eq $manifest) {
    return @(
      (New-Check "runtime manifest" "fail" "runtime-capture-manifest.json is missing or invalid.")
    )
  }

  $checks = @()
  if ($manifest.dryRun -eq $true) {
    $checks += New-Check "runtime manifest dry run" "fail" "Manifest was produced by -DryRun and is not runtime evidence."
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

  if ($manifest.includeSend -eq $true) {
    $checks += New-Check "send manifest flag" "pass" "Manifest includes send steps." $false
  } else {
    $status = if ($RequireSend) { "fail" } else { "warn" }
    $checks += New-Check "send manifest flag" $status "Manifest does not include send steps." $RequireSend
  }

  return $checks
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

  return New-Check $Name "pass" "Found: $(($matches | Select-Object -ExpandProperty Name) -join ', ')" $Required
}

if (!(Test-Path -LiteralPath $EvidencePath)) {
  throw "EvidencePath not found: $EvidencePath"
}

switch ($Profile) {
  "" {}
  "runtime-base" {}
  "RuntimeBase" {}
  "pre-m42" {
    $RequireSend = $true
    $RequireTelegramSmoke = $true
    $RequireDataNotice = $true
    $RequireStopDrill = $true
  }
  "PreM42" {
    $RequireSend = $true
    $RequireTelegramSmoke = $true
    $RequireDataNotice = $true
    $RequireStopDrill = $true
  }
  "pre-m20" {
    $RequireSend = $true
    $RequireTelegramSmoke = $true
    $RequirePilotDecision = $true
    $RequireDataNotice = $true
    $RequireDecisionMatrix = $true
    $RequireStopDrill = $true
  }
  "PreM20" {
    $RequireSend = $true
    $RequireTelegramSmoke = $true
    $RequirePilotDecision = $true
    $RequireDataNotice = $true
    $RequireDecisionMatrix = $true
    $RequireStopDrill = $true
  }
  "sender-risk" {
    $RequireStopDrill = $true
    $RequireSenderRecoveryNote = $true
  }
  "SenderRisk" {
    $RequireStopDrill = $true
    $RequireSenderRecoveryNote = $true
  }
  "pilot-daily" {
    $RequireDailyPilotLog = $true
    $RequireFinalMetrics = $true
  }
  "PilotDaily" {
    $RequireDailyPilotLog = $true
    $RequireFinalMetrics = $true
  }
  "post-pilot" {
    $RequirePilotDecision = $true
    $RequireDailyPilotLog = $true
    $RequireFinalMetrics = $true
  }
  "PilotFinal" {
    $RequirePilotDecision = $true
    $RequireDailyPilotLog = $true
    $RequireFinalMetrics = $true
  }
  "exposure-callback" {
    $RequireSend = $true
    $RequireExposureOnce = $true
    $RequireTelegramSmoke = $true
  }
  "ExposureCallback" {
    $RequireSend = $true
    $RequireExposureOnce = $true
    $RequireTelegramSmoke = $true
  }
  default {
    throw "Unknown audit profile: $Profile. Use runtime-base, pre-m42, pre-m20, sender-risk, pilot-daily, post-pilot, exposure-callback, or omit -Profile."
  }
}

$checks = @()
$checks += Test-File "commit metadata" "commit.txt"
$checks += Test-File "git status metadata" "git-status.txt"
$checks += Test-File "git diff metadata" "git-diff-stat.txt"
$checks += Test-File "evidence README" "README.md"
$checks += Test-File "evidence checklist" "CHECKLIST.md" $false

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
}

if ($RequireExposureOnce) {
  $checks += Test-File "exposure once" "38-exposure-once.txt"
}

if ($RequireTelegramSmoke) {
  $checks += Test-AnyFile "telegram command smoke evidence" @("09-telegram-command-smoke.*", "09-*telegram*.*") $true
  $checks += Test-AnyFile "telegram settings/remove/pause evidence" @("10-telegram-settings-remove-pause.*", "10-*telegram*.*") $true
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

$failures = @($checks | Where-Object { $_.required -and $_.status -eq "fail" })
$warnings = @($checks | Where-Object { $_.status -eq "warn" })

$result = [pscustomobject]@{
  ok = ($failures.Count -eq 0)
  auditedAt = (Get-Date).ToString("o")
  evidencePath = $EvidencePath
  requiredFailures = $failures.Count
  warnings = $warnings.Count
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
  }
}

if (!$result.ok -and !$WarnOnly) {
  exit 1
}
