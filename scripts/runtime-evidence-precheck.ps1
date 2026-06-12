param(
  [string]$EnvPath = ".env",
  [switch]$Json
)

$ErrorActionPreference = "Stop"

function New-Check {
  param(
    [string]$Name,
    [bool]$Ok,
    [string]$Status,
    [string]$Detail = "",
    [bool]$Required = $true,
    [string]$Action = ""
  )

  [pscustomobject]@{
    name = $Name
    ok = $Ok
    status = $Status
    detail = $Detail
    required = $Required
    action = $Action
  }
}

function Get-GitText {
  param([string[]]$GitArgs)

  try {
    $previousErrorActionPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    $output = git -c core.autocrlf=false @GitArgs 2>&1 | Out-String
    $exitCode = $LASTEXITCODE
    $ErrorActionPreference = $previousErrorActionPreference
    if ($exitCode -ne 0) {
      return $null
    }
    return $output.Trim()
  } catch {
    $ErrorActionPreference = "Stop"
    return $null
  }
}

function Invoke-DiagnosticsJson {
  param([string]$Path)

  $diagnostics = Join-Path "scripts" "preflight-diagnostics.ps1"
  if (!(Test-Path -LiteralPath $diagnostics)) {
    return [pscustomobject]@{
      ok = $false
      exitCode = 1
      output = ""
      checks = @((New-Check "preflight-diagnostics script" $false "missing" "Missing $diagnostics." $true "Restore scripts/preflight-diagnostics.ps1 before runtime capture."))
    }
  }

  $output = powershell -NoProfile -ExecutionPolicy Bypass -File $diagnostics -EnvPath $Path -Json 2>&1 | Out-String
  $exitCode = $LASTEXITCODE
  try {
    $parsed = $output | ConvertFrom-Json
    return [pscustomobject]@{
      ok = [bool]$parsed.ok
      exitCode = $exitCode
      output = $output.Trim()
      checks = @($parsed.checks)
    }
  } catch {
    return [pscustomobject]@{
      ok = $false
      exitCode = $exitCode
      output = $output.Trim()
      checks = @((New-Check "preflight-diagnostics json" $false "invalid-json" "Could not parse diagnostics JSON." $true "Run scripts/preflight-diagnostics.ps1 without -Json and fix the reported error."))
    }
  }
}

function Invoke-StaticContractJson {
  $staticAudit = Join-Path "scripts" "static-contract-audit.ps1"
  if (!(Test-Path -LiteralPath $staticAudit)) {
    return [pscustomobject]@{
      ok = $false
      exitCode = 1
      output = ""
      checks = @((New-Check "static-contract-audit script" $false "missing" "Missing $staticAudit." $true "Restore scripts/static-contract-audit.ps1 before runtime capture."))
    }
  }

  $output = powershell -NoProfile -ExecutionPolicy Bypass -File $staticAudit -Json 2>&1 | Out-String
  $exitCode = $LASTEXITCODE
  try {
    $parsed = $output | ConvertFrom-Json
    return [pscustomobject]@{
      ok = [bool]$parsed.ok
      exitCode = $exitCode
      output = $output.Trim()
      checks = @($parsed.checks)
    }
  } catch {
    return [pscustomobject]@{
      ok = $false
      exitCode = $exitCode
      output = $output.Trim()
      checks = @((New-Check "static-contract-audit json" $false "invalid-json" "Could not parse static contract audit JSON." $true "Run scripts/static-contract-audit.ps1 without -Json and fix the reported error."))
    }
  }
}

$gitStatus = Get-GitText @("status", "--porcelain")
$gitHead = Get-GitText @("rev-parse", "HEAD")
$staticContract = Invoke-StaticContractJson
$diagnostics = Invoke-DiagnosticsJson $EnvPath
$staticContractRequiredFailures = @($staticContract.checks | Where-Object { $_.required -and !$_.ok })
$staticContractWarnings = @($staticContract.checks | Where-Object { !$_.required -and !$_.ok })
$diagnosticRequiredFailures = @($diagnostics.checks | Where-Object { $_.required -and !$_.ok })
$diagnosticWarnings = @($diagnostics.checks | Where-Object { !$_.required -and !$_.ok })

$checks = @()
$checks += New-Check "git available" (-not [string]::IsNullOrWhiteSpace($gitHead)) "git" $(if ($gitHead) { "HEAD $gitHead" } else { "Could not read git HEAD." }) $true "Install Git and run this command inside the repository."
$checks += New-Check "clean worktree" ($gitStatus -ne $null -and $gitStatus.Length -eq 0) "git-status" $(if ($gitStatus -eq $null) { "Could not read git status." } elseif ($gitStatus.Length -eq 0) { "git status --porcelain is clean." } else { "Uncommitted changes are present." }) $true "Commit or intentionally discard local changes before collecting passing runtime evidence."
$checks += New-Check "evidence gitignore" (Select-String -Path ".gitignore" -Pattern "^evidence/$" -Quiet -ErrorAction SilentlyContinue) "presence" "evidence/ is ignored." $true "Add evidence/ to .gitignore before collecting local evidence."
$checks += New-Check "package manifest" (Test-Path -LiteralPath "package.json") "presence" "package.json exists." $true "Restore package.json before runtime capture."
$checks += New-Check "env example" (Test-Path -LiteralPath ".env.example") "presence" ".env.example exists." $true "Restore .env.example before preparing .env."
$checks += New-Check "docker compose file" (Test-Path -LiteralPath "docker-compose.yml") "presence" "docker-compose.yml exists." $true "Restore docker-compose.yml or document the alternate PostgreSQL runtime."
$checks += New-Check "prisma schema" (Test-Path -LiteralPath "prisma/schema.prisma") "presence" "prisma/schema.prisma exists." $true "Restore prisma/schema.prisma before Prisma validation."
$checks += New-Check "runtime checklist" (Test-Path -LiteralPath "NEXT-RUNTIME-STEPS.md") "presence" "NEXT-RUNTIME-STEPS.md exists." $true "Restore NEXT-RUNTIME-STEPS.md before handoff."
$checks += New-Check "evidence initializer" (Test-Path -LiteralPath "scripts/new-evidence-run.ps1") "presence" "scripts/new-evidence-run.ps1 exists." $true "Restore scripts/new-evidence-run.ps1 before creating evidence folders."
$checks += New-Check "runtime blocker refresh" (Test-Path -LiteralPath "scripts/update-runtime-blockers.ps1") "presence" "scripts/update-runtime-blockers.ps1 exists." $true "Restore scripts/update-runtime-blockers.ps1 before refreshing blocker cards."
$checks += New-Check "runtime capture" (Test-Path -LiteralPath "scripts/capture-runtime-evidence.ps1") "presence" "scripts/capture-runtime-evidence.ps1 exists." $true "Restore scripts/capture-runtime-evidence.ps1 before runtime capture."
$checks += New-Check "evidence audit" (Test-Path -LiteralPath "scripts/audit-evidence-pack.ps1") "presence" "scripts/audit-evidence-pack.ps1 exists." $true "Restore scripts/audit-evidence-pack.ps1 before evidence review."
$checks += New-Check "runtime capture guide" (Test-Path -LiteralPath "docs/m36-runtime-evidence-capture.md") "presence" "docs/m36-runtime-evidence-capture.md exists." $true "Restore docs/m36-runtime-evidence-capture.md before handoff."
$checks += New-Check "evidence audit guide" (Test-Path -LiteralPath "docs/m37-evidence-pack-audit.md") "presence" "docs/m37-evidence-pack-audit.md exists." $true "Restore docs/m37-evidence-pack-audit.md before handoff."
$checks += New-Check "static contract audit" ($staticContract.ok -and $staticContract.exitCode -eq 0) "static-contract" "static-contract-audit exit=$($staticContract.exitCode); requiredFailures=$($staticContractRequiredFailures.Count); warnings=$($staticContractWarnings.Count)" $true "Fix required static contract failures listed below."
$checks += @($staticContract.checks | Where-Object { !$_.ok } | ForEach-Object {
  New-Check "static:$($_.name)" ([bool]$_.ok) $_.status $_.detail ([bool]$_.required)
})
$checks += New-Check "preflight diagnostics" ($diagnostics.ok -and $diagnostics.exitCode -eq 0) "diagnostics" "preflight-diagnostics exit=$($diagnostics.exitCode); requiredFailures=$($diagnosticRequiredFailures.Count); warnings=$($diagnosticWarnings.Count)" $true "Fix required diagnostic failures listed below."
$checks += @($diagnostics.checks | ForEach-Object {
  New-Check "diagnostic:$($_.name)" ([bool]$_.ok) $_.status $_.detail ([bool]$_.required) $_.action
})

$requiredFailures = @($checks | Where-Object { $_.required -and !$_.ok })

$result = [pscustomobject]@{
  ok = ($requiredFailures.Count -eq 0)
  checkedAt = (Get-Date).ToString("o")
  commit = $gitHead
  envPath = $EnvPath
  requiredFailures = $requiredFailures.Count
  warnings = @($checks | Where-Object { !$_.required -and !$_.ok }).Count
  staticContractExitCode = $staticContract.exitCode
  staticContractRequiredFailures = $staticContractRequiredFailures.Count
  staticContractWarnings = $staticContractWarnings.Count
  diagnosticsExitCode = $diagnostics.exitCode
  diagnosticsRequiredFailures = $diagnosticRequiredFailures.Count
  diagnosticsWarnings = $diagnosticWarnings.Count
  checks = $checks
  nextCommands = @(
    "powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\new-evidence-run.ps1 -Name runtime",
    "powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\update-runtime-blockers.ps1 -EvidencePath `$evidence",
    "powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath `$evidence -Redact"
  )
}

if ($Json) {
  $result | ConvertTo-Json -Depth 6
} else {
  Write-Host "MVP runtime evidence precheck"
  Write-Host ""
  foreach ($check in $checks) {
    $marker = if ($check.ok) { "OK" } elseif ($check.required) { "FAIL" } else { "WARN" }
    Write-Host ("[{0}] {1}: {2} - {3}" -f $marker, $check.name, $check.status, $check.detail)
    if (!$check.ok -and ![string]::IsNullOrWhiteSpace($check.action)) {
      Write-Host ("      Next: {0}" -f $check.action)
    }
  }

  Write-Host ""
  if ($requiredFailures.Count -eq 0) {
    Write-Host "Ready to create a runtime evidence folder."
    Write-Host "Next:"
    Write-Host "  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\new-evidence-run.ps1 -Name runtime"
    Write-Host "  `$evidence = `"evidence\mvp-YYYYMMDD-HHMMSS-runtime`""
    Write-Host "  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\update-runtime-blockers.ps1 -EvidencePath `$evidence"
    Write-Host "  # Continue only if RUNTIME-BLOCKERS.md says PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED."
    Write-Host "  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath `$evidence -Redact"
  } else {
    Write-Host "Not ready to start runtime evidence capture."
    Write-Host "Fix required FAIL items, then rerun: .\scripts\runtime-evidence-precheck.ps1"
  }
}

if ($requiredFailures.Count -gt 0) {
  exit 1
}
