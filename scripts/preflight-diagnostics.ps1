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

function Get-CommandPath {
  param([string]$Name)

  $command = Get-Command $Name -ErrorAction SilentlyContinue
  if (!$command) {
    return $null
  }
  return $command.Source
}

function Get-VersionNumbers {
  param([string]$Text)

  $match = [regex]::Match($Text, "\d+(\.\d+){0,2}")
  if (!$match.Success) {
    return $null
  }

  return [version]$match.Value
}

function Test-CommandVersion {
  param(
    [string]$Name,
    [string[]]$Arguments,
    [version]$MinimumVersion,
    [bool]$Required = $true
  )

  $path = Get-CommandPath $Name
  if (!$path) {
    $action = switch ($Name) {
      "node" { "Install Node.js 22+ and reopen the terminal." }
      "npm" { "Install npm 10+ with Node.js 22+ and reopen the terminal." }
      default { "Install $Name and ensure it is on PATH." }
    }
    return New-Check $Name $false "missing" "$Name is not on PATH." $Required $action
  }

  try {
    $output = & $Name @Arguments 2>&1 | Out-String
    $version = Get-VersionNumbers $output
    if (!$version) {
      return New-Check $Name $false "unknown-version" "Found at $path, but version output was not parseable." $Required
    }

    $ok = $version -ge $MinimumVersion
    $status = if ($ok) { "ok" } else { "too-old" }
    $action = if ($ok) { "" } else { "Upgrade $Name to version $MinimumVersion or newer." }
    return New-Check $Name $ok $status "version $version, required >= $MinimumVersion" $Required $action
  } catch {
    return New-Check $Name $false "error" $_.Exception.Message $Required "Fix $Name execution and rerun diagnostics."
  }
}

function Test-CommandExists {
  param(
    [string]$CheckName,
    [string]$Name,
    [string[]]$Arguments,
    [bool]$Required = $true
  )

  $path = Get-CommandPath $Name
  if (!$path) {
    $action = switch ($CheckName) {
      "docker" { "Install Docker Desktop and reopen the terminal." }
      "docker-compose" { "Install Docker Desktop with Compose support and reopen the terminal." }
      "psql" { "Install PostgreSQL client tools, or use the documented Docker Compose psql path." }
      default { "Install $Name and ensure it is on PATH." }
    }
    return New-Check $CheckName $false "missing" "$Name is not on PATH." $Required $action
  }

  try {
    $output = & $Name @Arguments 2>&1 | Select-Object -First 1 | Out-String
    return New-Check $CheckName $true "ok" $output.Trim() $Required
  } catch {
    return New-Check $CheckName $false "error" $_.Exception.Message $Required "Fix $CheckName execution and rerun diagnostics."
  }
}

function Read-EnvFile {
  param([string]$Path)

  $values = @{}
  if (!(Test-Path -LiteralPath $Path)) {
    return $values
  }

  Get-Content -LiteralPath $Path | ForEach-Object {
    $line = $_.Trim()
    if ($line.Length -eq 0 -or $line.StartsWith("#")) {
      return
    }

    $parts = $line.Split("=", 2)
    if ($parts.Count -ne 2) {
      return
    }

    $name = $parts[0].Trim()
    $value = $parts[1].Trim()
    if ($value.StartsWith('"') -and $value.EndsWith('"')) {
      $value = $value.Substring(1, $value.Length - 2)
    }
    $values[$name] = $value
  }

  return $values
}

function Test-PowerShellVersion {
  $minimum = [version]"5.1"
  $current = $PSVersionTable.PSVersion
  return New-Check "powershell" ($current -ge $minimum) "version" "version $current, required >= $minimum"
}

function Test-DatabasePort {
  param([string]$DatabaseUrl)

  if ([string]::IsNullOrWhiteSpace($DatabaseUrl)) {
    return New-Check "database-port" $false "skipped" "DATABASE_URL is missing." $false "Set DATABASE_URL in .env before checking database reachability."
  }

  try {
    $uri = [uri]$DatabaseUrl
    $hostName = $uri.Host
    $port = if ($uri.Port -gt 0) { $uri.Port } else { 5432 }
    $client = [System.Net.Sockets.TcpClient]::new()
    try {
      $connection = $client.BeginConnect($hostName, $port, $null, $null)
      $connected = $connection.AsyncWaitHandle.WaitOne(1000)
      if ($connected) {
        $client.EndConnect($connection)
      }
      $action = if ($connected) { "" } else { "Start the local PostgreSQL service with npm run db:up, or point DATABASE_URL at a reachable database." }
      return New-Check "database-port" $connected "tcp" "TCP $hostName`:$port reachable: $connected" $false $action
    } finally {
      $client.Close()
    }
  } catch {
    return New-Check "database-port" $false "error" "Could not inspect DATABASE_URL host/port." $false "Check DATABASE_URL format in .env."
  }
}

function Test-EnvFile {
  param([string]$Path)

  if (!(Test-Path -LiteralPath $Path)) {
    return @(
      (New-Check "env-file" $false "missing" "Create .env from .env.example." $true "Run: Copy-Item .env.example .env, then edit .env."),
      (New-Check "DATABASE_URL" $false "missing" "Cannot inspect DATABASE_URL without .env." $true "Set DATABASE_URL in .env to the local sandbox PostgreSQL database."),
      (New-Check "TELEGRAM_BOT_TOKEN" $false "missing" "Cannot inspect TELEGRAM_BOT_TOKEN without .env." $true "Create a sandbox Telegram bot token and set TELEGRAM_BOT_TOKEN in .env.")
    )
  }

  $values = Read-EnvFile $Path
  $databaseUrl = $values["DATABASE_URL"]
  $telegramToken = $values["TELEGRAM_BOT_TOKEN"]
  $telegramTokenLooksValid = $telegramToken -match "^\d+:[A-Za-z0-9_-]{20,}$"
  $databaseUrlIsPresent = -not [string]::IsNullOrWhiteSpace($databaseUrl)

  return @(
    (New-Check "env-file" $true "ok" "Found $Path."),
    (New-Check "DATABASE_URL" $databaseUrlIsPresent "presence" "Value is present: $databaseUrlIsPresent" $true "Set DATABASE_URL in .env to the local sandbox PostgreSQL database."),
    (Test-DatabasePort $databaseUrl),
    (New-Check "TELEGRAM_BOT_TOKEN" ($telegramTokenLooksValid -and $telegramToken -ne "replace-me") "shape" "Token has valid sandbox shape: $telegramTokenLooksValid" $true "Set TELEGRAM_BOT_TOKEN in .env to a sandbox bot token, not a placeholder.")
  )
}

$checks = @()
$checks += Test-PowerShellVersion
$checks += Test-CommandVersion "node" @("--version") ([version]"22.0.0")
$checks += Test-CommandVersion "npm" @("--version") ([version]"10.0.0")
$checks += Test-CommandExists "docker" "docker" @("--version")
$checks += Test-CommandExists "docker-compose" "docker" @("compose", "version")
$checks += Test-CommandExists "psql" "psql" @("--version") $false
$checks += Test-EnvFile $EnvPath
$checks += New-Check "docker-compose.yml" (Test-Path -LiteralPath "docker-compose.yml") "presence" "Local PostgreSQL compose file exists."
$checks += New-Check "prisma-migration" (Test-Path -LiteralPath "prisma/migrations/20260612000000_init/migration.sql") "presence" "Initial migration file exists."
$checks += New-Check "package-lock.json" (Test-Path -LiteralPath "package-lock.json") "presence" "Missing lockfile is acceptable before first real npm install." $false

$requiredFailures = @($checks | Where-Object { $_.required -and !$_.ok })

if ($Json) {
  [pscustomobject]@{
    ok = ($requiredFailures.Count -eq 0)
    checkedAt = (Get-Date).ToString("o")
    checks = $checks
  } | ConvertTo-Json -Depth 5
} else {
  Write-Host "MVP runtime readiness"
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
    Write-Host "Ready for M23/M21 runtime commands."
    Write-Host "Next: npm install; npm run prisma:validate; npm run prisma:generate; npm run prisma:migrate:deploy; npm run preflight; npm run build; npm test"
  } else {
    Write-Host "Not ready for runtime verification yet."
    Write-Host "Fix required FAIL items, then rerun: .\scripts\preflight-diagnostics.ps1"
  }
}

if ($requiredFailures.Count -gt 0) {
  exit 1
}
