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
$checks += Test-PathCheck "exposure callback handler" "src/exposure/callback-handler.ts"
$checks += Test-PathCheck "exposure review source" "src/exposure/prisma-review-source.ts"
$checks += Test-PathCheck "review callback handler" "src/review/callback-handler.ts"
$checks += Test-PathCheck "review service" "src/review/review-service.ts"
$checks += Test-PathCheck "review repository contract" "src/review/review-repository.ts"
$checks += Test-PathCheck "prisma review repository" "src/review/prisma-review-repository.ts"

$checks += Test-PathCheck "runtime evidence precheck" "scripts/runtime-evidence-precheck.ps1"
$checks += Test-PathCheck "preflight diagnostics" "scripts/preflight-diagnostics.ps1"
$checks += Test-PathCheck "evidence initializer" "scripts/new-evidence-run.ps1"
$checks += Test-PathCheck "runtime blocker refresh" "scripts/update-runtime-blockers.ps1"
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
  "docs/m75-sender-safety-static-audit.md",
  "docs/m76-review-callback-static-audit.md",
  "docs/m77-callback-smoke-audit.md",
  "docs/m78-operator-callback-evidence-alignment.md",
  "docs/m79-runtime-blocker-source-summary.md"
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

  $checks += Test-TextPattern "bot review callback access checker wiring" $botSurface "handleReviewCallback\([\s\S]*accessChecker:\s*reviewAccessChecker" "Telegram review callback wiring passes the review access checker."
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

if (Test-Path -LiteralPath "src/exposure/callback-handler.ts") {
  $exposureCallback = Read-RequiredText "src/exposure/callback-handler.ts"

  $checks += Test-TextPattern "exposure callback parses exposure data" $exposureCallback "parseExposureCallback\(input\.data\)" "Exposure callbacks are parsed by the exposure parser."
  $checks += Test-TextPattern "exposure review source scoped by telegram user" $exposureCallback "getReviewItemsForBatch\(callback\.batchId, defaultExposureReviewCount, input\.telegramUserId\)" "Review CTA loads batch items scoped to the callback Telegram user."
  $checks += Test-TextPattern "exposure review loads opens starts in order" $exposureCallback "getReviewItemsForBatch\(callback\.batchId, defaultExposureReviewCount, input\.telegramUserId\)[\s\S]*markBatchOpened\(callback\.batchId, input\.telegramUserId, input\.now\(\)\)[\s\S]*reviewService\.startSession" "Review CTA confirms user-scoped review items, records opened state, then starts or reuses review."
  $checks += Test-TextPattern "exposure review source batch id" $exposureCallback "sourceExposureBatchId:\s*callback\.batchId" "Review sessions started from exposure CTA keep source exposure batch id."
  $checks += Test-TextPattern "exposure review count cap" $exposureCallback "defaultExposureReviewCount\s*=\s*3" "Exposure CTA review starts with the small default review count."
  $checks += Test-TextPattern "exposure read branch present" $exposureCallback 'callback\.kind === "read"' "Read-only exposure callbacks are handled without entering review start flow."
}

if (Test-Path -LiteralPath "src/exposure/prisma-review-source.ts") {
  $exposureReviewSource = Read-RequiredText "src/exposure/prisma-review-source.ts"

  $checks += Test-TextPattern "exposure review ordered items" $exposureReviewSource 'orderBy:\s*\{\s*sequence:\s*"asc"\s*\}' "Exposure review source keeps batch item order stable."
  $checks += Test-TextPattern "exposure review item limit" $exposureReviewSource "take:\s*limit" "Exposure review source honors the requested review item limit."
  $checks += Test-TextPattern "exposure review sent batch guard" $exposureReviewSource 'batch\.status !== "sent"' "Exposure review source only reads sent batches."
  $checks += Test-TextPattern "exposure review owner guard" $exposureReviewSource "batch\.user\.telegramUserId !== telegramUserId" "Exposure review source rejects batches owned by another Telegram user."
  $checks += Test-TextPattern "exposure opened sent guard" $exposureReviewSource 'batch\.status !== "sent"' "Opened-state writes require a sent batch."
  $checks += Test-TextPattern "exposure opened owner guard" $exposureReviewSource "batch\.user\.telegramUserId !== telegramUserId" "Opened-state writes require the callback Telegram user to own the batch."
  $checks += Test-TextPattern "exposure opened no overwrite" $exposureReviewSource "openedAt:\s*null" "Opened-state writes do not overwrite an existing openedAt value."
}

if (Test-Path -LiteralPath "src/review/callback-handler.ts") {
  $reviewCallback = Read-RequiredText "src/review/callback-handler.ts"

  $checks += Test-TextPattern "review callback parses review data" $reviewCallback "parseReviewCallback\(input\.data\)" "Review callbacks are parsed by the review parser."
  $checks += Test-TextPattern "review callback wrong user stale" $reviewCallback "isSessionOwnedByTelegramUser\(callback\.sessionId, input\.telegramUserId\)" "Review callbacks check Telegram user ownership before hint, answer, or exit actions."
  $checks += Test-TextOrder "review access before hint service" $reviewCallback "isSessionOwnedByTelegramUser\(callback\.sessionId, input\.telegramUserId\)" "service\.showHint" "Review ownership check runs before hint handling."
  $checks += Test-TextOrder "review access before answer service" $reviewCallback "isSessionOwnedByTelegramUser\(callback\.sessionId, input\.telegramUserId\)" "service\.answer" "Review ownership check runs before answer handling."
  $checks += Test-TextOrder "review access before abandon service" $reviewCallback "isSessionOwnedByTelegramUser\(callback\.sessionId, input\.telegramUserId\)" "service\.abandon" "Review ownership check runs before exit handling."
  $checks += Test-TextPattern "review answer requires message date" $reviewCallback "if \(!input\.messageDate\)" "Review answer callbacks require Telegram message date before response-time recording."
  $checks += Test-TextOrder "review message date before answer service" $reviewCallback "if \(!input\.messageDate\)" "service\.answer" "Review message-date guard runs before answer handling."
  $checks += Test-TextPattern "review answer passes question sent at" $reviewCallback "questionSentAt:\s*input\.messageDate" "Review answer callback passes Telegram message date as questionSentAt."
}

if (Test-Path -LiteralPath "src/review/review-service.ts") {
  $reviewService = Read-RequiredText "src/review/review-service.ts"

  $checks += Test-TextPattern "review service reuses source session" $reviewService "findSessionBySourceExposureBatch\(input\.sourceExposureBatchId\)" "Repeated exposure CTA taps reuse or reject an existing source review session."
  $checks += Test-TextPattern "review service active source reuse guard" $reviewService 'existing && existing\.status === "active"' "Repeated source review starts check active source sessions before creating another one."
  $checks += Test-TextPattern "review service duplicate answer stale" $reviewService 'answer === "duplicate"' "Duplicate review answer taps are surfaced as stale instead of double-counting."
  $checks += Test-TextPattern "review service answer transition intent" $reviewService "transition:\s*nextSequence > session\.items\.length \? \{ type: `"complete`" \} : \{ type: `"advance`", nextSequence \}" "Review service sends answer and transition intent together."
  $checks += Test-TextPatternAbsent "review service no separate sequence mutation" $reviewService "setCurrentSequence\(" "Answer-driven advance is not a separate service-level repository call."
  $checks += Test-TextPatternAbsent "review service no separate completion mutation" $reviewService "completeSession\(" "Answer-driven completion is not a separate service-level repository call."
}

if (Test-Path -LiteralPath "src/review/review-repository.ts") {
  $reviewRepository = Read-RequiredText "src/review/review-repository.ts"

  $checks += Test-TextPattern "review repository save answer transition" $reviewRepository "transition:\s*ReviewAnswerTransition" "Repository saveAnswer contract carries answer and transition together."
  $checks += Test-TextPattern "review repository no complete method" $reviewRepository "setSessionStatus\(sessionId: string, status: Extract<ReviewSessionStatus, `"abandoned`" \| `"expired`">" "Service-facing review repository only exposes status updates for abandon/expire outside answer transitions."
  $checks += Test-TextPatternAbsent "review repository no completeSession contract" $reviewRepository "completeSession\(sessionId" "completeSession is not part of the service-facing ReviewRepository contract."
  $checks += Test-TextPatternAbsent "review repository no setCurrentSequence contract" $reviewRepository "setCurrentSequence\(sessionId" "setCurrentSequence is not part of the service-facing ReviewRepository contract."
}

if (Test-Path -LiteralPath "src/review/prisma-review-repository.ts") {
  $prismaReviewRepository = Read-RequiredText "src/review/prisma-review-repository.ts"

  $checks += Test-TextPattern "prisma review source unique recovery" $prismaReviewRepository "findSessionBySourceExposureBatch\(input\.sourceExposureBatchId\)" "Prisma repository recovers existing review session for duplicate source exposure batch create."
  $checks += Test-TextPattern "prisma review source unique error guard" $prismaReviewRepository "isUniqueConstraintError\(error\)[\s\S]*findSessionBySourceExposureBatch\(input\.sourceExposureBatchId\)" "Prisma repository handles unique source exposure batch races by reloading the existing session."
  $checks += Test-TextPattern "prisma review save answer transaction" $prismaReviewRepository 'return await this\.prisma\.\$transaction' "Prisma saveAnswer persists answer and transition in one transaction."
  $checks += Test-TextPattern "prisma review active sequence guard" $prismaReviewRepository 'status:\s*"active"[\s\S]*currentSequence:\s*input\.sequence' "Prisma saveAnswer only records the current active sequence."
  $checks += Test-TextPattern "prisma review answer before transition" $prismaReviewRepository "reviewAnswer\.create[\s\S]*reviewSession\.updateMany[\s\S]*transitionUpdated\.count !== 1" "Prisma saveAnswer creates the answer before attempting and checking the answer-driven transition."
  $checks += Test-TextOrder "prisma review transition before vocabulary effect" $prismaReviewRepository "transitionUpdated\.count !== 1" "vocabularyItem\.update" "Prisma saveAnswer gates vocabulary effects behind transition success."
  $checks += Test-TextOrder "prisma review transition before daily effect" $prismaReviewRepository "transitionUpdated\.count !== 1" "dailyLearningState\.upsert" "Prisma saveAnswer gates daily-state effects behind transition success."
  $checks += Test-TextPattern "prisma review transition failure throw" $prismaReviewRepository "throw new ReviewTransitionFailed\(\)" "Prisma saveAnswer throws a transition sentinel when the answer transition updates no rows."
  $checks += Test-TextPattern "prisma review transition failure stale" $prismaReviewRepository "error instanceof ReviewTransitionFailed" "Prisma saveAnswer maps failed answer transition to stale."
  $checks += Test-TextPattern "prisma review answer unique duplicate" $prismaReviewRepository 'return "duplicate"' "Prisma saveAnswer reports duplicate answer taps."
  $checks += Test-TextPattern "prisma review transition count guard" $prismaReviewRepository "transitionUpdated\.count !== 1" "Prisma saveAnswer treats failed transition update as stale."
  $checks += Test-TextPattern "prisma review daily state increment" $prismaReviewRepository "reviewedCount:\s*\{\s*increment:\s*1,?\s*\}" "Prisma saveAnswer increments reviewedCount with answer persistence."
}

if (Test-Path -LiteralPath "src/app.ts") {
  $app = Read-RequiredText "src/app.ts"

  $checks += Test-TextPattern "app review repository access checker injection" $app "createBot\(env\.telegramBotToken, commands, reviewService, exposureReviewSource, reviewRepository\)" "App composition passes PrismaReviewRepository as the review access checker."
}

if (Test-Path -LiteralPath "scripts/audit-evidence-pack.ps1") {
  $evidenceAudit = Read-RequiredText "scripts/audit-evidence-pack.ps1"

  $checks += Test-TextPattern "audit runtime precheck gate switch" $evidenceAudit '\[switch\]\$RequireRuntimePrecheckGate' "Evidence audit exposes RequireRuntimePrecheckGate."
  $checks += Test-TextPattern "audit runtime-base requires precheck gate" $evidenceAudit 'name = "runtime-base"[\s\S]*RequireRuntimePrecheckGate' "runtime-base profile requires the runtime precheck gate."
  $checks += Test-TextPattern "audit pre-m42 requires precheck gate" $evidenceAudit 'name = "pre-m42"[\s\S]*RequireRuntimePrecheckGate' "pre-m42 profile requires the runtime precheck gate."
  $checks += Test-TextPattern "audit pre-m20 requires precheck gate" $evidenceAudit 'name = "pre-m20"[\s\S]*RequireRuntimePrecheckGate' "pre-m20 profile requires the runtime precheck gate."
  $checks += Test-TextPattern "audit exposure callback requires precheck gate" $evidenceAudit 'name = "exposure-callback"[\s\S]*RequireRuntimePrecheckGate' "exposure-callback profile requires the runtime precheck gate."
  $checks += Test-TextPattern "audit default requires precheck gate" $evidenceAudit 'Profile\.Trim\(\)\.Length -eq 0[\s\S]*RequireRuntimePrecheckGate = \$true' "Default evidence audit requires the runtime precheck gate."
  $checks += Test-TextPattern "audit precheck summary gated failure" $evidenceAudit 'Test-PrecheckSummary[\s\S]*RequiredGate[\s\S]*"fail"' "Evidence audit can fail missing or failed runtime precheck summaries when the gate is required."
  $checks += Test-TextPattern "audit blocker card required file" $evidenceAudit 'Test-File "runtime blocker card" "RUNTIME-BLOCKERS\.md"' "Evidence audit requires RUNTIME-BLOCKERS.md."
  $checks += Test-TextPattern "audit blocker status function" $evidenceAudit 'function Test-RuntimeBlockerCardStatus' "Evidence audit checks RUNTIME-BLOCKERS.md status."
  $checks += Test-TextPattern "audit blocker status exact gate" $evidenceAudit 'PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED' "Evidence audit requires the exact blocker-card passed status."
  $checks += Test-TextPattern "audit blocker next action" $evidenceAudit 'update-runtime-blockers\.ps1' "Evidence audit next actions point operators to blocker refresh."
  $checks += Test-TextPattern "audit callback smoke switch" $evidenceAudit '\[switch\]\$RequireCallbackSmoke' "Evidence audit exposes RequireCallbackSmoke."
  $checks += Test-TextPattern "audit pre-m42 requires callback smoke" $evidenceAudit 'name = "pre-m42"[\s\S]*RequireCallbackSmoke' "pre-m42 profile requires callback smoke evidence."
  $checks += Test-TextPattern "audit pre-m20 requires callback smoke" $evidenceAudit 'name = "pre-m20"[\s\S]*RequireCallbackSmoke' "pre-m20 profile requires callback smoke evidence."
  $checks += Test-TextPattern "audit pre-m42 requires exposure once" $evidenceAudit 'name = "pre-m42"[\s\S]*RequireExposureOnce' "pre-m42 profile requires exposure:once evidence before callback review."
  $checks += Test-TextPattern "audit pre-m20 requires exposure once" $evidenceAudit 'name = "pre-m20"[\s\S]*RequireExposureOnce' "pre-m20 profile requires exposure:once evidence before callback review."
  $checks += Test-TextPattern "audit exposure once manifest flag" $evidenceAudit 'includeExposureOnce[\s\S]*exposure once manifest flag[\s\S]*RequireExposureOnce' "Evidence audit ties RequireExposureOnce to the runtime capture manifest flag."
  $checks += Test-TextPattern "audit manifest evidence path check" $evidenceAudit 'runtime manifest evidence path[\s\S]*evidencePath matches the audited folder' "Evidence audit checks manifest evidencePath against the audited folder."
  $checks += Test-TextPattern "audit manifest commit check" $evidenceAudit 'manifest\.commit[\s\S]*runtime manifest commit[\s\S]*commit\.txt' "Evidence audit checks manifest commit against commit.txt."
  $checks += Test-TextPattern "audit manifest commit next action" $evidenceAudit '\^runtime manifest commit\$[\s\S]*same clean commit recorded in commit\.txt' "Evidence audit gives a specific next action for manifest commit mismatches."
  $checks += Test-TextPattern "audit manifest evidence path next action" $evidenceAudit '\^runtime manifest evidence path\$[\s\S]*exact evidence folder passed to this audit' "Evidence audit gives a specific next action for manifest evidencePath mismatches."
  $checks += Test-TextOrder "audit manifest commit next action before fallback" $evidenceAudit '"\^runtime manifest commit\$"\s*\{' '"\^runtime manifest"\s*\{' "Evidence audit checks the manifest commit next action before the generic runtime manifest fallback."
  $checks += Test-TextOrder "audit manifest evidence path next action before fallback" $evidenceAudit '"\^runtime manifest evidence path\$"\s*\{' '"\^runtime manifest"\s*\{' "Evidence audit checks the manifest evidencePath next action before the generic runtime manifest fallback."
  $checks += Test-TextPattern "audit manifest required step coverage" $evidenceAudit 'runtime manifest required steps[\s\S]*Missing, skipped, failed, or mismatched required manifest steps' "Evidence audit requires manifest step records for required runtime evidence files."
  $checks += Test-TextPattern "audit manifest exposure once step coverage" $evidenceAudit 'RequireExposureOnce[\s\S]*step = "exposure once"; output = "38-exposure-once\.txt"' "Evidence audit requires the exposure:once manifest step when exposure once is required."
  $checks += Test-TextPattern "audit manifest required steps next action" $evidenceAudit '\^runtime manifest required steps\$[\s\S]*matching non-skipped exitCode 0 step records' "Evidence audit gives a specific next action for missing or mismatched required manifest step records."
  $checks += Test-TextPattern "audit send manifest next action" $evidenceAudit '\^send manifest flag\$[\s\S]*capture-runtime-evidence\.ps1 with -IncludeSend -FailOnSenderRisk' "Evidence audit gives a specific next action for missing send manifest flags."
  $checks += Test-TextPattern "audit exposure once manifest next action" $evidenceAudit '\^exposure once manifest flag\$[\s\S]*capture-runtime-evidence\.ps1 with -IncludeExposureOnce' "Evidence audit gives a specific next action for missing exposure-once manifest flags."
  $checks += Test-TextPattern "audit exposure callback requires callback smoke" $evidenceAudit 'name = "exposure-callback"[\s\S]*RequireCallbackSmoke' "exposure-callback profile requires callback smoke evidence."
  $checks += Test-TextPattern "audit exposure callback evidence file" $evidenceAudit "39-exposure-callback-smoke" "Evidence audit checks exposure callback smoke file 39."
  $checks += Test-TextPattern "audit review callback evidence file" $evidenceAudit "40-review-callback-smoke" "Evidence audit checks review callback smoke file 40."
  $checks += Test-TextPattern "audit any-file nonempty guard" $evidenceAudit '\$emptyMatches\s*=\s*@\(\$matches\s*\|\s*Where-Object\s*\{\s*\$_.Length\s*-eq\s*0\s*\}\)' "Evidence audit rejects empty wildcard evidence files."
}

if (Test-Path -LiteralPath "docs/m42-pre-m20-operator-decision-matrix.md") {
  $m42MatrixDoc = Read-RequiredText "docs/m42-pre-m20-operator-decision-matrix.md"

  $checks += Test-TextPattern "m42 doc exposure once evidence" $m42MatrixDoc "38-exposure-once\.txt" "M42 source doc requires exposure:once evidence."
  $checks += Test-TextPattern "m42 doc exposure callback evidence" $m42MatrixDoc "39-exposure-callback-smoke" "M42 source doc requires exposure callback smoke evidence."
  $checks += Test-TextPattern "m42 doc review callback evidence" $m42MatrixDoc "40-review-callback-smoke" "M42 source doc requires review callback smoke evidence."
  $checks += Test-TextPattern "m42 doc exposure callback profile" $m42MatrixDoc "exposure-callback" "M42 source doc requires exposure-callback audit output."
  $checks += Test-TextPattern "m42 doc callback behavior scope" $m42MatrixDoc "read/opened[\s\S]*review CTA[\s\S]*answer[\s\S]*duplicate/stale[\s\S]*wrong-user" "M42 source doc names the callback behaviors the operator must inspect."
}

if (Test-Path -LiteralPath "docs/m20-pilot-readiness-gate.md") {
  $m20GateDoc = Read-RequiredText "docs/m20-pilot-readiness-gate.md"

  $checks += Test-TextPattern "m20 doc exposure once evidence" $m20GateDoc "38-exposure-once\.txt" "M20 gate requires exposure:once evidence."
  $checks += Test-TextPattern "m20 doc exposure callback evidence" $m20GateDoc "39-exposure-callback-smoke" "M20 gate requires exposure callback smoke evidence."
  $checks += Test-TextPattern "m20 doc review callback evidence" $m20GateDoc "40-review-callback-smoke" "M20 gate requires review callback smoke evidence."
  $checks += Test-TextPattern "m20 doc exposure callback profile" $m20GateDoc "exposure-callback" "M20 gate requires exposure-callback audit output."
}

if (Test-Path -LiteralPath "scripts/new-evidence-run.ps1") {
  $newEvidenceRun = Read-RequiredText "scripts/new-evidence-run.ps1"

  $checks += Test-TextPattern "new evidence m42 exposure once template" $newEvidenceRun "38-exposure-once\.txt exists from the intended runtime" "Generated M42 matrix requires exposure:once evidence."
  $checks += Test-TextPattern "new evidence m42 callback 39 template" $newEvidenceRun "39-exposure-callback-smoke evidence shows read/opened" "Generated M42 matrix requires exposure callback smoke review."
  $checks += Test-TextPattern "new evidence m42 callback 40 template" $newEvidenceRun "40-review-callback-smoke evidence shows review CTA" "Generated M42 matrix requires review callback smoke review."
  $checks += Test-TextPattern "new evidence m42 exposure callback profile template" $newEvidenceRun "exposure-callback audit output has no required failures" "Generated templates require exposure-callback audit output."
  $checks += Test-TextPattern "new evidence m20 callback scope template" $newEvidenceRun "Callback ownership checks cover read/opened, review CTA, answer, duplicate/stale, and wrong-user behavior" "Generated M20 decision names the callback behaviors to review."
  $checks += Test-TextPattern "new evidence blocker source section" $newEvidenceRun '## Blocking Sources' "Generated runtime blocker card includes a blocking-source summary."
  $checks += Test-TextPattern "new evidence blocker static source count" $newEvidenceRun 'Repository/static contract blockers' "Generated runtime blocker card reports static contract blockers."
  $checks += Test-TextPattern "new evidence blocker diagnostic source count" $newEvidenceRun 'Local runtime diagnostic blockers' "Generated runtime blocker card reports local runtime diagnostic blockers."
  $checks += Test-TextPattern "new evidence blocker repository source count" $newEvidenceRun 'Repository handoff blockers' "Generated runtime blocker card reports repository handoff blockers."
  $checks += Test-TextPattern "new evidence blocker precheck text exit" $newEvidenceRun 'Precheck text exit code' "Generated runtime blocker card reports the precheck text exit code."
  $checks += Test-TextPattern "new evidence blocker precheck json exit" $newEvidenceRun 'Precheck JSON exit code' "Generated runtime blocker card reports the precheck JSON exit code."
  $checks += Test-TextPattern "new evidence blocker refresh command" $newEvidenceRun 'update-runtime-blockers\.ps1' "Generated runtime blocker card includes a refresh command."
  $checks += Test-TextPattern "new evidence blocker status gate" $newEvidenceRun 'PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED' "Generated runtime blocker card uses the exact precheck-passed status gate."
  $checks += Test-TextPattern "new evidence blocker next valid command" $newEvidenceRun '## Next Valid Command' "Generated runtime blocker card has a next valid command section."
  $checks += Test-TextPattern "new evidence blocker capture gate" $newEvidenceRun 'Do not run runtime capture yet\. Fix required failures, then refresh this card\.' "Generated runtime blocker card gates runtime capture behind refreshed precheck."
  $checks += Test-TextPattern "new evidence next steps status gate" $newEvidenceRun 'Continue only after `RUNTIME-BLOCKERS\.md` says `PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED`' "Generated NEXT-STEPS card gates capture behind the blocker-card status."
  $checks += Test-TextPattern "new evidence manifest provenance note" $newEvidenceRun 'runtime-capture-manifest\.json` must record this evidence folder path and the same commit as `commit\.txt`' "Generated NEXT-STEPS tells operators about manifest provenance."
  $checks += Test-TextPattern "new evidence callback combined manifest capture" $newEvidenceRun 'capture-runtime-evidence\.ps1[\s\S]*-IncludeSend -IncludeExposureOnce[\s\S]*Profile exposure-callback' "Generated NEXT-STEPS captures send and exposure once in one manifest before the exposure-callback audit."
}

if (Test-Path -LiteralPath "scripts/update-runtime-blockers.ps1") {
  $updateRuntimeBlockers = Read-RequiredText "scripts/update-runtime-blockers.ps1"

  $checks += Test-TextPattern "update blockers reruns precheck text" $updateRuntimeBlockers '00-runtime-evidence-precheck\.txt' "Runtime blocker refresh captures precheck text output."
  $checks += Test-TextPattern "update blockers reruns precheck json" $updateRuntimeBlockers '00-runtime-evidence-precheck\.json' "Runtime blocker refresh captures precheck JSON output."
  $checks += Test-TextPattern "update blockers writes exit codes" $updateRuntimeBlockers '00-runtime-evidence-precheck-exit-codes\.txt' "Runtime blocker refresh records precheck exit codes."
  $checks += Test-TextPattern "update blockers writes card" $updateRuntimeBlockers 'RUNTIME-BLOCKERS\.md' "Runtime blocker refresh regenerates the blocker card."
  $checks += Test-TextPattern "update blockers source summary" $updateRuntimeBlockers '## Blocking Sources' "Runtime blocker refresh keeps the blocking-source summary."
  $checks += Test-TextPattern "update blockers status gate" $updateRuntimeBlockers 'PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED' "Runtime blocker refresh uses the exact precheck-passed status gate."
  $checks += Test-TextPattern "update blockers next valid command" $updateRuntimeBlockers '## Next Valid Command' "Runtime blocker refresh writes the next valid command section."
  $checks += Test-TextPattern "update blockers capture gate" $updateRuntimeBlockers 'Do not run runtime capture yet\. Fix required failures, then refresh this card\.' "Runtime blocker refresh blocks capture while required failures remain."
  $checks += Test-TextPattern "update blockers capture success branch" $updateRuntimeBlockers 'if \(\$requiredFailures\.Count -eq 0\)[\s\S]*capture-runtime-evidence\.ps1' "Runtime blocker refresh shows capture only in the zero-required-failures branch."
}

if (Test-Path -LiteralPath "scripts/runtime-evidence-precheck.ps1") {
  $runtimePrecheck = Read-RequiredText "scripts/runtime-evidence-precheck.ps1"

  $checks += Test-TextPattern "precheck requires blocker refresh script" $runtimePrecheck 'runtime blocker refresh[\s\S]*scripts/update-runtime-blockers\.ps1 exists' "Runtime precheck requires the blocker refresh script."
  $checks += Test-TextPattern "precheck next commands include blocker refresh" $runtimePrecheck 'nextCommands[\s\S]*new-evidence-run\.ps1[\s\S]*update-runtime-blockers\.ps1[\s\S]*capture-runtime-evidence\.ps1' "Runtime precheck JSON nextCommands include the blocker refresh step before capture."
  $checks += Test-TextPattern "precheck text output includes blocker refresh" $runtimePrecheck 'Ready to create a runtime evidence folder[\s\S]*update-runtime-blockers\.ps1[\s\S]*RUNTIME-BLOCKERS\.md says PRECHECK PASSED' "Runtime precheck text output tells the operator to refresh blockers before capture."
}

if (Test-Path -LiteralPath "scripts/capture-runtime-evidence.ps1") {
  $runtimeCapture = Read-RequiredText "scripts/capture-runtime-evidence.ps1"

  $checks += Test-TextPattern "capture manifest exposure once flag" $runtimeCapture 'includeExposureOnce\s*=\s*\[bool\]\$IncludeExposureOnce' "Runtime capture records whether exposure:once was requested."
  $checks += Test-TextPattern "capture manifest commit" $runtimeCapture 'commit\s*=\s*\$script:GitCommitAtStart' "Runtime capture records the git commit in the manifest."
}

if (Test-Path -LiteralPath "NEXT-RUNTIME-STEPS.md") {
  $nextRuntimeSteps = Read-RequiredText "NEXT-RUNTIME-STEPS.md"

  $checks += Test-TextPattern "runtime steps callback evidence 39" $nextRuntimeSteps "39-exposure-callback-smoke" "Runtime steps tell the operator to save exposure callback smoke evidence."
  $checks += Test-TextPattern "runtime steps callback evidence 40" $nextRuntimeSteps "40-review-callback-smoke" "Runtime steps tell the operator to save review callback smoke evidence."
  $checks += Test-TextPattern "runtime steps exposure once before callback audit" $nextRuntimeSteps "IncludeExposureOnce[\s\S]*Profile exposure-callback" "Runtime steps collect exposure:once evidence before the callback-focused audit."
  $checks += Test-TextPattern "runtime steps blocker refresh before capture" $nextRuntimeSteps 'update-runtime-blockers\.ps1[\s\S]*capture-runtime-evidence\.ps1' "Runtime steps refresh blockers before runtime capture."
  $checks += Test-TextPattern "runtime steps callback combined manifest capture" $nextRuntimeSteps 'capture-runtime-evidence\.ps1[\s\S]*-IncludeSend -IncludeExposureOnce[\s\S]*Profile exposure-callback' "Runtime steps capture send and exposure once in one manifest before the exposure-callback audit."
  $checks += Test-TextPattern "runtime steps manual send diagnostic only" $nextRuntimeSteps 'Manual diagnostic equivalent only:[\s\S]*includeSend[\s\S]*capture-runtime-evidence\.ps1[\s\S]*-IncludeSend -FailOnSenderRisk' "Runtime steps do not present manual send commands as profile-passing evidence."
  $checks += Test-TextPattern "runtime steps manual exposure diagnostic only" $nextRuntimeSteps 'Manual diagnostic equivalent only:[\s\S]*includeExposureOnce[\s\S]*exposure once -> 38-exposure-once\.txt[\s\S]*capture-runtime-evidence\.ps1[\s\S]*-IncludeExposureOnce' "Runtime steps do not present manual exposure:once commands as profile-passing evidence."
}

if (Test-Path -LiteralPath "docs/m21-runtime-evidence-queries.md") {
  $m21Queries = Read-RequiredText "docs/m21-runtime-evidence-queries.md"

  $checks += Test-TextPattern "m21 tee object manifest caveat" $m21Queries 'Tee-Object commands below[\s\S]*do not replace the manifest-backed capture[\s\S]*RequireSend[\s\S]*RequireExposureOnce' "M21 manual commands are marked as diagnostic context, not manifest-backed profile evidence."
}

if (Test-Path -LiteralPath "docs/m37-evidence-pack-audit.md") {
  $m37EvidenceAudit = Read-RequiredText "docs/m37-evidence-pack-audit.md"

  $checks += Test-TextPattern "m37 require send manifest flag doc" $m37EvidenceAudit 'With `-RequireSend`:[\s\S]*includeSend: true[\s\S]*plan once[\s\S]*sender state before send[\s\S]*send once' "M37 documents send manifest flag and step requirements."
}

if (Test-Path -LiteralPath "docs/m77-callback-smoke-audit.md") {
  $m77CallbackSmoke = Read-RequiredText "docs/m77-callback-smoke-audit.md"

  $checks += Test-TextPattern "m77 manual exposure diagnostic caveat" $m77CallbackSmoke 'manual `npm run exposure:once` capture can help diagnose failures[\s\S]*does not create the manifest flag or required manifest step records' "M77 no longer treats manual exposure:once output as profile-passing evidence."
}

if (Test-Path -LiteralPath "docs/m38-mvp-readiness-snapshot.md") {
  $m38Snapshot = Read-RequiredText "docs/m38-mvp-readiness-snapshot.md"

  $checks += Test-TextPattern "m38 blocker refresh guidance" $m38Snapshot 'update-runtime-blockers\.ps1' "M38 routes operators through the blocker refresh command."
  $checks += Test-TextPattern "m38 no clear blocker wording" $m38Snapshot 'refresh RUNTIME-BLOCKERS\.md' "M38 uses refresh wording for blocker clearance."
}

if (Test-Path -LiteralPath "docs/m60-runtime-evidence-precheck.md") {
  $m60Precheck = Read-RequiredText "docs/m60-runtime-evidence-precheck.md"

  $checks += Test-TextPattern "m60 static contract precheck" $m60Precheck 'static-contract-audit\.ps1' "M60 documents that precheck requires static contract audit success."
  $checks += Test-TextPattern "m60 blocker refresh command" $m60Precheck 'update-runtime-blockers\.ps1' "M60 documents refreshing blocker cards in an existing evidence folder."
  $checks += Test-TextPattern "m60 env path consistency" $m60Precheck 'canonical runtime env file is `\.env`[\s\S]*-EnvPath' "M60 documents .env default and consistent custom EnvPath usage."
}

if (Test-Path -LiteralPath "docs/m64-runtime-blocker-card.md") {
  $m64BlockerCard = Read-RequiredText "docs/m64-runtime-blocker-card.md"

  $checks += Test-TextPattern "m64 refresh semantics" $m64BlockerCard 'refresh.*RUNTIME-BLOCKERS\.md|update-runtime-blockers\.ps1' "M64 documents runtime blocker card refresh behavior."
  $checks += Test-TextPattern "m64 next valid command" $m64BlockerCard 'next valid command' "M64 documents the blocker card's next valid command behavior."
  $checks += Test-TextPattern "m64 blocking source summary" $m64BlockerCard 'blocker source summary' "M64 documents the blocking-source summary."
  $checks += Test-TextPattern "m64 env path consistency" $m64BlockerCard 'default env file is `\.env`[\s\S]*-EnvPath' "M64 documents .env default and custom EnvPath refresh usage."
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
