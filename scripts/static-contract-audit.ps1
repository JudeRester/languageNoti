param(
  [switch]$Json
)

$ErrorActionPreference = "Stop"

function New-Check {
  param(
    [string]$Name,
    [bool]$Ok,
    [string]$Status,
    [string]$Detail,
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

function Test-PathCheck {
  param(
    [string]$Name,
    [string]$Path,
    [bool]$Required = $true
  )

  $ok = Test-Path -LiteralPath $Path
  return New-Check $Name $ok "presence" $(if ($ok) { "$Path exists." } else { "$Path is missing." }) $Required
}

function Test-TextPattern {
  param(
    [string]$Name,
    [string]$Text,
    [string]$Pattern,
    [string]$Detail,
    [bool]$Required = $true
  )

  $ok = $Text -match $Pattern
  return New-Check $Name $ok "pattern" $Detail $Required
}

function Test-PackageScript {
  param(
    [object]$PackageJson,
    [string]$Name,
    [string]$Expected
  )

  $actual = $PackageJson.scripts.$Name
  $ok = $actual -eq $Expected
  return New-Check "package script:$Name" $ok "package-json" $(if ($ok) { "$Name=$Expected" } else { "Expected $Name=$Expected; actual=$actual" })
}

function Read-RequiredText {
  param([string]$Path)

  if (!(Test-Path -LiteralPath $Path)) {
    throw "Required file missing: $Path"
  }

  return Get-Content -LiteralPath $Path -Raw
}

$checks = @()

$checks += Test-PathCheck "package manifest" "package.json"
$checks += Test-PathCheck "prisma schema" "prisma/schema.prisma"
$checks += Test-PathCheck "initial migration" "prisma/migrations/20260612000000_init/migration.sql"
$checks += Test-PathCheck "runtime steps" "NEXT-RUNTIME-STEPS.md"
$checks += Test-PathCheck "verification gates" "Projects/Telegram SRS Bot/Verification Gates.md"

$checks += Test-PathCheck "runtime evidence precheck" "scripts/runtime-evidence-precheck.ps1"
$checks += Test-PathCheck "preflight diagnostics" "scripts/preflight-diagnostics.ps1"
$checks += Test-PathCheck "evidence initializer" "scripts/new-evidence-run.ps1"
$checks += Test-PathCheck "runtime capture" "scripts/capture-runtime-evidence.ps1"
$checks += Test-PathCheck "evidence audit" "scripts/audit-evidence-pack.ps1"
$checks += Test-PathCheck "sender state diagnostic" "scripts/check-sender-state.ps1"

$checks += Test-PathCheck "runtime blocker card doc" "docs/m64-runtime-blocker-card.md"
$checks += Test-PathCheck "readiness snapshot" "docs/m38-mvp-readiness-snapshot.md"
$checks += Test-PathCheck "pilot readiness gate" "docs/m20-pilot-readiness-gate.md"
$checks += Test-PathCheck "smoke checklist" "docs/m18-mvp-smoke-checklist.md"

foreach ($doc in @(
  "docs/m60-runtime-evidence-precheck.md",
  "docs/m61-evidence-precheck-capture.md",
  "docs/m62-precheck-audit-summary.md",
  "docs/m63-precheck-action-hints.md",
  "docs/m64-runtime-blocker-card.md",
  "docs/m65-readiness-snapshot-refresh.md",
  "docs/m66-static-contract-audit.md",
  "docs/m67-static-audit-runbook-surface.md"
)) {
  $checks += Test-PathCheck "handoff doc:$doc" $doc
}

$package = $null
if (Test-Path -LiteralPath "package.json") {
  try {
    $package = Get-Content -LiteralPath "package.json" -Raw | ConvertFrom-Json
    $checks += New-Check "package json parse" $true "json" "package.json parsed."
  } catch {
    $checks += New-Check "package json parse" $false "json" "package.json could not be parsed."
  }
}

if ($null -ne $package) {
  $checks += New-Check "node engine" ($package.engines.node -eq ">=22.0.0") "package-json" "Node engine should be >=22.0.0."
  $checks += New-Check "npm engine" ($package.engines.npm -eq ">=10.0.0") "package-json" "npm engine should be >=10.0.0."

  $checks += Test-PackageScript $package "preflight" "tsx src/jobs/preflight.ts"
  $checks += Test-PackageScript $package "plan:once" "tsx src/jobs/plan-once.ts"
  $checks += Test-PackageScript $package "send:once" "tsx src/jobs/send-once.ts"
  $checks += Test-PackageScript $package "exposure:once" "tsx src/jobs/exposure-once.ts"
  $checks += Test-PackageScript $package "build" "tsc --noEmit"
  $checks += Test-PackageScript $package "test" "vitest run"
  $checks += Test-PackageScript $package "db:up" "docker compose up -d postgres"
  $checks += Test-PackageScript $package "prisma:validate" "prisma validate"
  $checks += Test-PackageScript $package "prisma:generate" "prisma generate"
  $checks += Test-PackageScript $package "prisma:migrate:deploy" "prisma migrate deploy"
}

if (Test-Path -LiteralPath "prisma/schema.prisma") {
  $schema = Read-RequiredText "prisma/schema.prisma"

  foreach ($enumName in @("UserStatus", "VocabularyStatus", "BatchStatus", "ExposureEventStatus", "ExposureEventSource", "ReviewSessionStatus", "ReviewResult")) {
    $checks += Test-TextPattern "prisma enum:$enumName" $schema "(?m)^enum\s+$enumName\s+\{" "$enumName enum exists."
  }

  foreach ($modelName in @("User", "UserSettings", "VocabularyItem", "ExposureBatch", "ExposureBatchItem", "ExposureEvent", "ReviewSession", "ReviewSessionItem", "ReviewAnswer", "DailyLearningState")) {
    $checks += Test-TextPattern "prisma model:$modelName" $schema "(?m)^model\s+$modelName\s+\{" "$modelName model exists."
  }

  foreach ($mapName in @("users", "user_settings", "vocabulary_items", "exposure_batches", "exposure_batch_items", "exposure_events", "review_sessions", "review_session_items", "review_answers", "daily_learning_states")) {
    $checks += Test-TextPattern "prisma table:$mapName" $schema "@@map\(`"$mapName`"\)" "$mapName table mapping exists."
  }

  $checks += Test-TextPattern "vocabulary unique term" $schema "@@unique\(\[userId,\s*normalizedTerm\]\)" "Vocabulary terms are unique per user."
  $checks += Test-TextPattern "daily state unique date" $schema "@@unique\(\[userId,\s*learningDate\]\)" "Daily learning state is unique per user/date."
  $checks += Test-TextPattern "batch idempotency key" $schema "idempotencyKey\s+String\s+@unique" "Exposure batch idempotency key is unique."
  $checks += Test-TextPattern "batch item sequence unique" $schema "@@unique\(\[batchId,\s*sequence\]\)" "Batch item sequence is unique per batch."
  $checks += Test-TextPattern "review session source batch unique" $schema "sourceExposureBatchId\s+String\?\s+@unique" "Review session has one source exposure batch."
  $checks += Test-TextPattern "review answer sequence unique" $schema "@@unique\(\[reviewSessionId,\s*sequence\]\)" "Review answer sequence is unique per session."
}

$failures = @($checks | Where-Object { $_.required -and !$_.ok })
$warnings = @($checks | Where-Object { !$_.required -and !$_.ok })

$result = [pscustomobject]@{
  ok = ($failures.Count -eq 0)
  checkedAt = (Get-Date).ToString("o")
  requiredFailures = $failures.Count
  warnings = $warnings.Count
  checks = $checks
}

if ($Json) {
  $result | ConvertTo-Json -Depth 5
} else {
  Write-Host "MVP static contract audit"
  Write-Host ""
  foreach ($check in $checks) {
    $marker = if ($check.ok) { "OK" } elseif ($check.required) { "FAIL" } else { "WARN" }
    Write-Host ("[{0}] {1}: {2} - {3}" -f $marker, $check.name, $check.status, $check.detail)
  }

  Write-Host ""
  if ($result.ok) {
    Write-Host "Static contract checks passed. Runtime evidence is still required."
  } else {
    Write-Host "Static contract failures found. Fix them before collecting runtime evidence."
  }
}

if (!$result.ok) {
  exit 1
}
