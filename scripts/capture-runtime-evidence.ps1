param(
  [string]$EvidencePath = "",
  [string]$Root = "evidence",
  [string]$Name = "runtime",
  [string]$EnvPath = ".env",
  [switch]$UseDockerComposeForSenderState,
  [switch]$IncludeSend,
  [switch]$IncludeExposureOnce,
  [switch]$FailOnSenderRisk,
  [switch]$ContinueOnFailure,
  [switch]$SkipInstall,
  [switch]$SkipEvidenceDiagnostics,
  [switch]$AllowDirtyWorktree,
  [switch]$Redact,
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"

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

function Import-EnvFile {
  param([string]$Path)

  $values = Read-EnvFile $Path
  foreach ($key in $values.Keys) {
    Set-Item -Path "Env:$key" -Value $values[$key]
  }
  return $values
}

function Write-TextFile {
  param(
    [string]$Path,
    [string]$Content
  )

  $parent = Split-Path -Parent $Path
  if (![string]::IsNullOrWhiteSpace($parent) -and !(Test-Path -LiteralPath $parent)) {
    New-Item -ItemType Directory -Path $parent | Out-Null
  }
  $Content | Set-Content -LiteralPath $Path -Encoding UTF8
}

function Get-GitStatusShort {
  try {
    $previousErrorActionPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    $output = git -c core.autocrlf=false status --porcelain 2>&1 | Out-String
    $exitCode = $LASTEXITCODE
    $ErrorActionPreference = $previousErrorActionPreference
    if ($exitCode -ne 0) {
      return "git status failed"
    }
    return $output.Trim()
  } catch {
    $ErrorActionPreference = "Stop"
    return "git unavailable"
  }
}

function Get-GitCommitHead {
  try {
    $previousErrorActionPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    $output = git -c core.autocrlf=false rev-parse HEAD 2>&1 | Out-String
    $exitCode = $LASTEXITCODE
    $ErrorActionPreference = $previousErrorActionPreference
    if ($exitCode -ne 0) {
      return "git rev-parse failed"
    }
    return $output.Trim()
  } catch {
    $ErrorActionPreference = "Stop"
    return "git unavailable"
  }
}

function Redact-Text {
  param(
    [string]$Text,
    [hashtable]$Secrets
  )

  if (!$Redact) {
    return $Text
  }

  $redacted = $Text
  foreach ($key in @("DATABASE_URL", "TELEGRAM_BOT_TOKEN")) {
    $value = $Secrets[$key]
    if (![string]::IsNullOrWhiteSpace($value)) {
      $redacted = $redacted.Replace($value, "<redacted:$key>")
    }
  }
  return $redacted
}

function New-EvidencePath {
  if (![string]::IsNullOrWhiteSpace($EvidencePath)) {
    if (!(Test-Path -LiteralPath $EvidencePath)) {
      New-Item -ItemType Directory -Path $EvidencePath | Out-Null
    }
    return $EvidencePath
  }

  $initializer = Join-Path "scripts" "new-evidence-run.ps1"
  if (!(Test-Path -LiteralPath $initializer)) {
    throw "Missing evidence initializer: $initializer"
  }

  $args = @("-File", $initializer, "-Root", $Root, "-Name", $Name)
  if ($SkipEvidenceDiagnostics) {
    $args += "-SkipDiagnostics"
  }
  $output = powershell -NoProfile -ExecutionPolicy Bypass @args 2>&1 | Out-String
  $match = [regex]::Match($output, "Created evidence run:\s*(.+)")
  if (!$match.Success) {
    throw "Could not parse evidence path from new-evidence-run.ps1 output.`n$output"
  }
  return $match.Groups[1].Value.Trim()
}

function Invoke-CapturedStep {
  param(
    [string]$StepName,
    [string]$OutputFile,
    [scriptblock]$Command,
    [bool]$IsSendStep = $false
  )

  Write-Host "Running $StepName..."
  if ($DryRun) {
    $script:StepResults += [pscustomobject]@{
      step = $StepName
      output = $OutputFile
      exitCode = $null
      skipped = $true
      sendStep = $IsSendStep
    }
    return
  }

  try {
    $output = & $Command 2>&1 | Out-String
    $exitCode = $LASTEXITCODE
    if ($null -eq $exitCode) {
      $exitCode = 0
    }
  } catch {
    $message = $_.Exception.Message
    Write-TextFile (Join-Path $script:Evidence $OutputFile) (Redact-Text $message $script:Secrets)
    $script:StepResults += [pscustomobject]@{
      step = $StepName
      output = $OutputFile
      exitCode = 1
      skipped = $false
      sendStep = $IsSendStep
    }
    if (!$ContinueOnFailure) {
      throw
    }
    return
  }

  Write-TextFile (Join-Path $script:Evidence $OutputFile) (Redact-Text $output $script:Secrets)
  $script:StepResults += [pscustomobject]@{
    step = $StepName
    output = $OutputFile
    exitCode = $exitCode
    skipped = $false
    sendStep = $IsSendStep
  }
  if ($exitCode -ne 0 -and !$ContinueOnFailure) {
    throw "$StepName failed with exit code $exitCode. See $OutputFile."
  }
}

$script:InitialGitStatus = Get-GitStatusShort
$script:GitCommitAtStart = Get-GitCommitHead
$script:WorktreeDirty = ($script:InitialGitStatus.Length -gt 0)
$script:Secrets = Import-EnvFile $EnvPath
$script:Evidence = New-EvidencePath
$script:StepResults = @()
$script:CaptureFailureMessage = ""

Write-Host "Capturing runtime evidence in: $script:Evidence"
try {
  if ($script:WorktreeDirty -and !$AllowDirtyWorktree) {
    throw "Worktree has uncommitted changes. Commit or stash changes before runtime capture, or rerun with -AllowDirtyWorktree."
  }

  if (!$IncludeSend) {
    Write-Host "Send steps are disabled. Use -IncludeSend to capture plan/send evidence."
  }

  if (!$SkipInstall) {
    Invoke-CapturedStep "npm install" "01-npm-install.txt" { npm install }
  }

  Invoke-CapturedStep "prisma validate" "02-prisma-validate.txt" { npm run prisma:validate }
  Invoke-CapturedStep "prisma generate" "03-prisma-generate.txt" { npm run prisma:generate }
  Invoke-CapturedStep "prisma migrate deploy" "04-prisma-migrate-deploy.txt" { npm run prisma:migrate:deploy }
  Invoke-CapturedStep "preflight" "05-preflight.txt" { npm run preflight }
  Invoke-CapturedStep "build" "06-build.txt" { npm run build }
  Invoke-CapturedStep "test" "07-test.txt" { npm test }

  $runtimeFailures = @($script:StepResults | Where-Object { !$_.sendStep -and $_.exitCode -ne $null -and $_.exitCode -ne 0 })
  $canRunSendSteps = $runtimeFailures.Count -eq 0

  if (($IncludeSend -or $IncludeExposureOnce) -and !$canRunSendSteps) {
    Write-Host "Skipping send steps because runtime gates have failures."
  }

  if ($IncludeSend -and $canRunSendSteps) {
    Invoke-CapturedStep "plan once" "11-plan-once.txt" { npm run plan:once } $true
    Invoke-CapturedStep "sender state before send" "12-sender-state-before-send.txt" {
      $args = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ".\scripts\check-sender-state.ps1")
      if ($UseDockerComposeForSenderState) {
        $args += "-UseDockerCompose"
      }
      if ($FailOnSenderRisk) {
        $args += "-FailOnRisk"
      }
      powershell @args
    } $true
    Invoke-CapturedStep "send once" "13-send-once.txt" { npm run send:once } $true
  }

  if ($IncludeExposureOnce -and $canRunSendSteps) {
    Invoke-CapturedStep "exposure once" "38-exposure-once.txt" { npm run exposure:once } $true
  }
} catch {
  $script:CaptureFailureMessage = $_.Exception.Message
  Write-Host "Runtime evidence capture stopped: $script:CaptureFailureMessage"
}

$manifest = [pscustomobject]@{
  capturedAt = (Get-Date).ToString("o")
  evidencePath = $script:Evidence
  commit = $script:GitCommitAtStart
  gitCommitAtStart = $script:GitCommitAtStart
  dryRun = [bool]$DryRun
  continueOnFailure = [bool]$ContinueOnFailure
  includeSend = [bool]$IncludeSend
  includeExposureOnce = [bool]$IncludeExposureOnce
  failOnSenderRisk = [bool]$FailOnSenderRisk
  useDockerComposeForSenderState = [bool]$UseDockerComposeForSenderState
  skipInstall = [bool]$SkipInstall
  allowDirtyWorktree = [bool]$AllowDirtyWorktree
  worktreeDirty = [bool]$script:WorktreeDirty
  gitStatusAtStart = $script:InitialGitStatus
  redacted = [bool]$Redact
  stoppedByFailure = ($script:CaptureFailureMessage.Length -gt 0)
  failureMessage = $script:CaptureFailureMessage
  steps = $script:StepResults
}

Write-TextFile (Join-Path $script:Evidence "runtime-capture-manifest.json") ($manifest | ConvertTo-Json -Depth 5)

$failed = @($script:StepResults | Where-Object { $_.exitCode -ne $null -and $_.exitCode -ne 0 })
if ($failed.Count -gt 0 -or $script:CaptureFailureMessage.Length -gt 0) {
  Write-Host "Runtime evidence capture finished with failures. See runtime-capture-manifest.json."
  exit 1
}

Write-Host "Runtime evidence capture completed."
