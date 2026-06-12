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

function Test-TextPatternAbsent {
  param(
    [string]$Name,
    [string]$Text,
    [string]$Pattern,
    [string]$Detail,
    [bool]$Required = $true
  )

  $ok = $Text -notmatch $Pattern
  return New-Check $Name $ok "pattern-absent" $Detail $Required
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

function Test-TextOrder {
  param(
    [string]$Name,
    [string]$Text,
    [string]$FirstPattern,
    [string]$SecondPattern,
    [string]$Detail,
    [bool]$Required = $true
  )

  $first = [regex]::Match($Text, $FirstPattern)
  $second = [regex]::Match($Text, $SecondPattern)
  $ok = $first.Success -and $second.Success -and $first.Index -lt $second.Index
  return New-Check $Name $ok "pattern-order" $Detail $Required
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
$checks += Test-PathCheck "grammy bot surface" "src/bot/grammy-bot.ts"
$checks += Test-PathCheck "domain defaults" "src/domain/defaults.ts"
$checks += Test-PathCheck "exposure planner" "src/scheduler/planner.ts"
$checks += Test-PathCheck "exposure message formatter" "src/exposure/message.ts"
$checks += Test-PathCheck "exposure sender" "src/exposure/sender.ts"
$checks += Test-PathCheck "exposure sender types" "src/exposure/sender-types.ts"
$checks += Test-PathCheck "exposure sender runner" "src/exposure/sender-runner.ts"
$checks += Test-PathCheck "sender run exit helper" "src/jobs/sender-run-exit.ts"
$checks += Test-PathCheck "send once job" "src/jobs/send-once.ts"
$checks += Test-PathCheck "exposure once job" "src/jobs/exposure-once.ts"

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
  "docs/m67-static-audit-runbook-surface.md",
  "docs/m68-migration-static-guardrail.md",
  "docs/m69-static-audit-summary.md",
  "docs/m70-audit-next-actions.md",
  "docs/m71-db-evidence-audit.md",
  "docs/m72-post-pilot-metrics-audit.md",
  "docs/m73-bot-command-surface-audit.md",
  "docs/m74-planner-policy-static-audit.md",
  "docs/m75-sender-safety-static-audit.md"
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
  $checks += Test-TextPattern "prisma default timezone" $schema 'timezone\s+String\s+@default\("Asia/Seoul"\)' "Prisma default timezone is Asia/Seoul."
  $checks += Test-TextPattern "prisma default daily target" $schema "dailyTargetCount\s+Int\s+@default\(10\)" "Prisma default N/day is 10."
  $checks += Test-TextPattern "prisma default window start" $schema 'allowedWindowStart\s+String\s+@default\("09:00"\)' "Prisma default window start is 09:00."
  $checks += Test-TextPattern "prisma default window end" $schema 'allowedWindowEnd\s+String\s+@default\("21:00"\)' "Prisma default window end is 21:00."
  $checks += Test-TextPattern "prisma default max pings" $schema "maxPingsPerDay\s+Int\s+@default\(2\)" "Prisma default max pings/day is 2."
  $checks += Test-TextPattern "prisma default min interval" $schema "minPingIntervalMinutes\s+Int\s+@default\(90\)" "Prisma default min ping interval is 90 minutes."
}

if (Test-Path -LiteralPath "src/bot/grammy-bot.ts") {
  $botSurface = Read-RequiredText "src/bot/grammy-bot.ts"

  foreach ($commandName in @("start", "help", "add", "remove", "list", "today", "settings", "pause", "resume")) {
    $checks += Test-TextPattern "bot command:$commandName" $botSurface ('\bbot\.command\(\s*[''"]' + [regex]::Escape($commandName) + '[''"]') "/$commandName command is wired in the Telegram bot."
  }

  $checks += Test-TextPatternAbsent "bot command:no standalone review" $botSurface '\bbot\.command\(\s*[''"]review[''"]' "Review entry remains exposure CTA callbacks, not a standalone /review command."

  $allowedCommands = @("add", "archive", "help", "list", "pause", "remove", "resume", "settings", "start", "today")
  $declaredCommands = @(
    [regex]::Matches($botSurface, '\bbot\.command\(\s*[''"]([^''"]+)[''"]') |
      ForEach-Object { $_.Groups[1].Value } |
      Sort-Object -Unique
  )
  $unexpectedCommands = @($declaredCommands | Where-Object { $allowedCommands -notcontains $_ })
  $checks += New-Check "bot command allow-list" ($unexpectedCommands.Count -eq 0) "command-surface" $(if ($unexpectedCommands.Count -eq 0) { "Declared commands are allowed: $($declaredCommands -join ', ')." } else { "Unexpected commands: $($unexpectedCommands -join ', ')." })
}

if (Test-Path -LiteralPath "src/domain/defaults.ts") {
  $defaults = Read-RequiredText "src/domain/defaults.ts"

  $checks += Test-TextPattern "default timezone" $defaults 'defaultUserTimezone\s*=\s*"Asia/Seoul"' "Default timezone is Asia/Seoul."
  $checks += Test-TextPattern "default daily target" $defaults "defaultDailyTargetCount\s*=\s*10" "Default N/day is 10."
  $checks += Test-TextPattern "default allowed window start" $defaults 'defaultAllowedWindowStart:\s*LocalTime\s*=\s*"09:00"' "Default allowed window starts at 09:00."
  $checks += Test-TextPattern "default allowed window end" $defaults 'defaultAllowedWindowEnd:\s*LocalTime\s*=\s*"21:00"' "Default allowed window ends at 21:00."
  $checks += Test-TextPattern "default max pings" $defaults "defaultMaxPingsPerDay\s*=\s*2" "Default max pings/day is 2."
  $checks += Test-TextPattern "default min ping interval" $defaults "defaultMinPingIntervalMinutes\s*=\s*90" "Default minimum ping interval is 90 minutes."
}

if (Test-Path -LiteralPath "src/scheduler/planner.ts") {
  $planner = Read-RequiredText "src/scheduler/planner.ts"

  $checks += Test-TextPattern "planner min batch size" $planner "minBatchSize\s*=\s*3" "Planner minimum batch size is 3."
  $checks += Test-TextPattern "planner max batch size" $planner "maxBatchSize\s*=\s*8" "Planner maximum batch size is 8."
  $checks += Test-TextPattern "planner batch size formula" $planner "Math\.ceil\(dailyTargetCount / maxPingsPerDay\)" "Planner derives batch size from N/day divided by max pings/day."
  $checks += Test-TextPattern "planner batch size clamp" $planner "clamp\(Math\.ceil\(dailyTargetCount / maxPingsPerDay\), minBatchSize, maxBatchSize\)" "Planner clamps automatic batch size between min and max."
  $checks += Test-TextPattern "planner effective ping cap" $planner "Math\.min\(input\.settings\.maxPingsPerDay, maxSlots\)" "Planner caps effective pings by max pings/day and window capacity."
}

if (Test-Path -LiteralPath "src/exposure/message.ts") {
  $messageFormatter = Read-RequiredText "src/exposure/message.ts"

  $checks += Test-TextPattern "exposure message item cap guard" $messageFormatter "input\.items\.length > 8" "Exposure message rejects more than 8 vocabulary items."
  $checks += Test-TextPattern "exposure message item cap error" $messageFormatter "more than 8 items" "Exposure message cap error documents the 8-item limit."
}

if (Test-Path -LiteralPath "src/exposure/sender-types.ts") {
  $senderTypes = Read-RequiredText "src/exposure/sender-types.ts"

  $checks += Test-TextPattern "sender outcome sent unrecorded type" $senderTypes 'status:\s*"sent_unrecorded"' "Sender outcome includes sent_unrecorded."
  $checks += Test-TextPattern "sender outcome failed unrecorded type" $senderTypes 'status:\s*"failed_unrecorded"' "Sender outcome includes failed_unrecorded."
}

if (Test-Path -LiteralPath "src/exposure/sender.ts") {
  $sender = Read-RequiredText "src/exposure/sender.ts"

  $checks += Test-TextPattern "sender reports sent unrecorded" $sender 'markBatchSent[\s\S]*status:\s*"sent_unrecorded"' "Sender surfaces successful Telegram send with unrecorded DB sent-state write."
  $checks += Test-TextPattern "sender reports failed unrecorded" $sender 'markBatchFailed[\s\S]*status:\s*"failed_unrecorded"' "Sender surfaces Telegram failure with unrecorded DB failed-state write."
  $checks += Test-TextPattern "sender preserves failed unrecorded reason" $sender 'reason:\s*result\.reason' "failed_unrecorded preserves the original send failure reason."
  $checks += Test-TextPattern "sender records failed unrecorded record error" $sender 'recordError:' "failed_unrecorded includes DB recording failure detail."
}

if (Test-Path -LiteralPath "src/exposure/sender-runner.ts") {
  $senderRunner = Read-RequiredText "src/exposure/sender-runner.ts"

  $checks += Test-TextPattern "sender runner exposes unrecorded count" $senderRunner "unrecordedCount:\s*number" "Sender runner result exposes unrecordedCount."
  $checks += Test-TextPattern "sender runner initializes unrecorded count" $senderRunner "unrecordedCount:\s*0" "Sender runner initializes unrecordedCount to 0."
  $checks += Test-TextPattern "sender runner detects unrecorded outcomes" $senderRunner 'outcome\.status === "sent_unrecorded" \|\| outcome\.status === "failed_unrecorded"' "Sender runner detects both unrecorded outcome statuses."
  $checks += Test-TextPattern "sender runner increments unrecorded count" $senderRunner "result\.unrecordedCount \+= 1" "Sender runner increments unrecordedCount."
  $checks += Test-TextPattern "sender runner stops after unrecorded" $senderRunner "result\.unrecordedCount \+= 1;\s*break;" "Sender runner stops draining after an unrecorded outcome."
}

if (Test-Path -LiteralPath "src/jobs/sender-run-exit.ts") {
  $senderRunExit = Read-RequiredText "src/jobs/sender-run-exit.ts"

  $checks += Test-TextPattern "sender run exit helper unrecorded fail" $senderRunExit "result\.unrecordedCount > 0" "Shared sender run exit helper fails unrecorded sender runs."
}

if (Test-Path -LiteralPath "src/jobs/send-once.ts") {
  $sendOnce = Read-RequiredText "src/jobs/send-once.ts"

  $checks += Test-TextPattern "send once uses sender exit helper" $sendOnce 'shouldFailForSenderRun\(result\)' "send:once uses shared sender run exit helper."
  $checks += Test-TextPattern "send once nonzero on unrecorded" $sendOnce "process\.exitCode = 1" "send:once exits nonzero when helper reports failure."
}

if (Test-Path -LiteralPath "src/jobs/exposure-once.ts") {
  $exposureOnce = Read-RequiredText "src/jobs/exposure-once.ts"

  $checks += Test-TextOrder "exposure once planner before sender" $exposureOnce "dailyPlanner\.runOnce\(\)" "senderRunner\.run\(" "exposure:once runs planning before sending."
  $checks += Test-TextPattern "exposure once uses sender exit helper" $exposureOnce 'shouldFailForSenderRun\(sent\)' "exposure:once uses shared sender run exit helper."
  $checks += Test-TextPattern "exposure once nonzero on unrecorded" $exposureOnce "process\.exitCode = 1" "exposure:once exits nonzero when helper reports failure."
}

if (Test-Path -LiteralPath "prisma/migrations/20260612000000_init/migration.sql") {
  $migration = Read-RequiredText "prisma/migrations/20260612000000_init/migration.sql"

  foreach ($enumName in @("UserStatus", "VocabularyStatus", "BatchStatus", "BatchSizeMode", "ExposureEventStatus", "ExposureEventSource", "ReviewSessionStatus", "ReviewResult")) {
    $checks += Test-TextPattern "migration enum:$enumName" $migration "CREATE TYPE `"$enumName`" AS ENUM" "$enumName enum is created in the initial migration."
  }

  foreach ($tableName in @("users", "user_settings", "vocabulary_items", "exposure_batches", "exposure_batch_items", "exposure_events", "review_sessions", "review_session_items", "review_answers", "daily_learning_states")) {
    $checks += Test-TextPattern "migration table:$tableName" $migration "CREATE TABLE `"$tableName`"" "$tableName table is created in the initial migration."
  }

  foreach ($indexName in @(
    "users_telegram_user_id_key",
    "vocabulary_items_user_id_normalized_term_key",
    "exposure_batches_idempotency_key_key",
    "exposure_batch_items_batch_id_sequence_key",
    "exposure_events_batch_id_sequence_key",
    "review_sessions_source_exposure_batch_id_key",
    "review_session_items_review_session_id_sequence_key",
    "review_answers_review_session_id_sequence_key",
    "daily_learning_states_user_id_learning_date_key"
  )) {
    $checks += Test-TextPattern "migration index:$indexName" $migration "CREATE UNIQUE INDEX `"$indexName`"" "$indexName unique index is created in the initial migration."
  }

  foreach ($constraintName in @(
    "user_settings_user_id_fkey",
    "vocabulary_items_user_id_fkey",
    "exposure_batches_user_id_fkey",
    "exposure_batch_items_batch_id_fkey",
    "exposure_events_batch_id_fkey",
    "review_sessions_user_id_fkey",
    "review_sessions_source_exposure_batch_id_fkey",
    "review_session_items_review_session_id_fkey",
    "review_answers_review_session_id_fkey",
    "daily_learning_states_user_id_fkey"
  )) {
    $checks += Test-TextPattern "migration fk:$constraintName" $migration "CONSTRAINT `"$constraintName`" FOREIGN KEY" "$constraintName foreign key is created in the initial migration."
  }

  $checks += Test-TextPattern "migration review source set null" $migration "review_sessions_source_exposure_batch_id_fkey.*ON DELETE SET NULL" "Review source exposure batch FK uses ON DELETE SET NULL."
  $checks += Test-TextPattern "migration cascade deletes" $migration "ON DELETE CASCADE" "Initial migration includes cascade delete relationships."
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
