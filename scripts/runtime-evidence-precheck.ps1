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
    [bool]$Required = $true
  )

  [pscustomobject]@{
    name = $Name
    ok = $Ok
    status = $Status
    detail = $Detail
    required = $Required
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
      checks = @((New-Check "preflight-diagnostics script" $false "missing" "Missing $diagnostics."))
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
      checks = @((New-Check "preflight-diagnostics json" $false "invalid-json" "Could not parse diagnostics JSON."))
    }
  }
}

$gitStatus = Get-GitText @("status", "--porcelain")
$gitHead = Get-GitText @("rev-parse", "HEAD")
$diagnostics = Invoke-DiagnosticsJson $EnvPath
$diagnosticRequiredFailures = @($diagnostics.checks | Where-Object { $_.required -and !$_.ok })
$diagnosticWarnings = @($diagnostics.checks | Where-Object { !$_.required -and !$_.ok })

$checks = @()
$checks += New-Check "git available" (-not [string]::IsNullOrWhiteSpace($gitHead)) "git" $(if ($gitHead) { "HEAD $gitHead" } else { "Could not read git HEAD." })
$checks += New-Check "clean worktree" ($gitStatus -ne $null -and $gitStatus.Length -eq 0) "git-status" $(if ($gitStatus -eq $null) { "Could not read git status." } elseif ($gitStatus.Length -eq 0) { "git status --porcelain is clean." } else { "Uncommitted changes are present." })
$checks += New-Check "evidence gitignore" (Select-String -Path ".gitignore" -Pattern "^evidence/$" -Quiet -ErrorAction SilentlyContinue) "presence" "evidence/ is ignored."
$checks += New-Check "package manifest" (Test-Path -LiteralPath "package.json") "presence" "package.json exists."
$checks += New-Check "env example" (Test-Path -LiteralPath ".env.example") "presence" ".env.example exists."
$checks += New-Check "docker compose file" (Test-Path -LiteralPath "docker-compose.yml") "presence" "docker-compose.yml exists."
$checks += New-Check "prisma schema" (Test-Path -LiteralPath "prisma/schema.prisma") "presence" "prisma/schema.prisma exists."
$checks += New-Check "runtime checklist" (Test-Path -LiteralPath "NEXT-RUNTIME-STEPS.md") "presence" "NEXT-RUNTIME-STEPS.md exists."
$checks += New-Check "evidence initializer" (Test-Path -LiteralPath "scripts/new-evidence-run.ps1") "presence" "scripts/new-evidence-run.ps1 exists."
$checks += New-Check "runtime capture" (Test-Path -LiteralPath "scripts/capture-runtime-evidence.ps1") "presence" "scripts/capture-runtime-evidence.ps1 exists."
$checks += New-Check "evidence audit" (Test-Path -LiteralPath "scripts/audit-evidence-pack.ps1") "presence" "scripts/audit-evidence-pack.ps1 exists."
$checks += New-Check "runtime capture guide" (Test-Path -LiteralPath "docs/m36-runtime-evidence-capture.md") "presence" "docs/m36-runtime-evidence-capture.md exists."
$checks += New-Check "evidence audit guide" (Test-Path -LiteralPath "docs/m37-evidence-pack-audit.md") "presence" "docs/m37-evidence-pack-audit.md exists."
$checks += New-Check "preflight diagnostics" ($diagnostics.ok -and $diagnostics.exitCode -eq 0) "diagnostics" "preflight-diagnostics exit=$($diagnostics.exitCode); requiredFailures=$($diagnosticRequiredFailures.Count); warnings=$($diagnosticWarnings.Count)"
$checks += @($diagnostics.checks | ForEach-Object {
  New-Check "diagnostic:$($_.name)" ([bool]$_.ok) $_.status $_.detail ([bool]$_.required)
})

$requiredFailures = @($checks | Where-Object { $_.required -and !$_.ok })

$result = [pscustomobject]@{
  ok = ($requiredFailures.Count -eq 0)
  checkedAt = (Get-Date).ToString("o")
  commit = $gitHead
  envPath = $EnvPath
  requiredFailures = $requiredFailures.Count
  warnings = @($checks | Where-Object { !$_.required -and !$_.ok }).Count
  diagnosticsExitCode = $diagnostics.exitCode
  diagnosticsRequiredFailures = $diagnosticRequiredFailures.Count
  diagnosticsWarnings = $diagnosticWarnings.Count
  checks = $checks
  nextCommands = @(
    "powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\new-evidence-run.ps1 -Name runtime",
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
  }

  Write-Host ""
  if ($requiredFailures.Count -eq 0) {
    Write-Host "Ready to create a runtime evidence folder."
    Write-Host "Next:"
    Write-Host "  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\new-evidence-run.ps1 -Name runtime"
    Write-Host "  `$evidence = `"evidence\mvp-YYYYMMDD-HHMMSS-runtime`""
    Write-Host "  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath `$evidence -Redact"
  } else {
    Write-Host "Not ready to start runtime evidence capture."
    Write-Host "Fix required FAIL items, then rerun: .\scripts\runtime-evidence-precheck.ps1"
  }
}

if ($requiredFailures.Count -gt 0) {
  exit 1
}
