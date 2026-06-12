param(
  [string]$EnvPath = ".env",
  [string]$DatabaseUrl = "",
  [string]$OutputPath = "",
  [int]$StaleMinutes = 15,
  [int]$RecentHours = 48,
  [switch]$UseDockerCompose,
  [string]$DockerComposeService = "postgres",
  [string]$DockerDatabase = "language_noti",
  [string]$DockerUser = "postgres",
  [switch]$FailOnRisk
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

function Get-DatabaseUrl {
  if (![string]::IsNullOrWhiteSpace($DatabaseUrl)) {
    return $DatabaseUrl
  }

  if (![string]::IsNullOrWhiteSpace($env:DATABASE_URL)) {
    return $env:DATABASE_URL
  }

  $values = Read-EnvFile $EnvPath
  return $values["DATABASE_URL"]
}

function Test-Psql {
  $command = Get-Command psql -ErrorAction SilentlyContinue
  if (!$command) {
    throw "psql is not on PATH. Re-run with -UseDockerCompose or install PostgreSQL client tools."
  }
}

function Test-DockerCompose {
  $command = Get-Command docker -ErrorAction SilentlyContinue
  if (!$command) {
    throw "docker is not on PATH. Cannot use -UseDockerCompose."
  }
}

function Test-SafeDockerIdentifier {
  param(
    [string]$Name,
    [string]$Value
  )

  if ($Value -notmatch "^[A-Za-z0-9][A-Za-z0-9_-]*$") {
    throw "$Name contains unsupported characters. Use only letters, numbers, underscore, and hyphen, and do not start with hyphen."
  }
}

function Write-OutputText {
  param([string]$Text)

  if ([string]::IsNullOrWhiteSpace($OutputPath)) {
    Write-Output $Text
    return
  }

  $parent = Split-Path -Parent $OutputPath
  if (![string]::IsNullOrWhiteSpace($parent) -and !(Test-Path -LiteralPath $parent)) {
    New-Item -ItemType Directory -Path $parent | Out-Null
  }
  $Text | Set-Content -LiteralPath $OutputPath -Encoding UTF8
  Write-Host "Wrote sender state report: $OutputPath"
}

function Invoke-SqlFile {
  param(
    [string]$Path,
    [switch]$TuplesOnly
  )

  if ($UseDockerCompose) {
    $psqlArgs = @("-U", $DockerUser, "-d", $DockerDatabase, "-X", "-v", "ON_ERROR_STOP=1")
    if ($TuplesOnly) {
      $psqlArgs += @("-t", "-A")
    }
    $psqlArgs += @("-f", "-")
    return Get-Content -LiteralPath $Path | docker compose exec -T $DockerComposeService psql @psqlArgs 2>&1 | Out-String
  }

  $psqlArgs = @($script:ResolvedDatabaseUrl, "-X", "-v", "ON_ERROR_STOP=1")
  if ($TuplesOnly) {
    $psqlArgs += @("-t", "-A")
  }
  $psqlArgs += @("-f", $Path)
  return & psql @psqlArgs 2>&1 | Out-String
}

if ($UseDockerCompose) {
  Test-SafeDockerIdentifier "DockerComposeService" $DockerComposeService
  Test-SafeDockerIdentifier "DockerDatabase" $DockerDatabase
  Test-SafeDockerIdentifier "DockerUser" $DockerUser
  Test-DockerCompose
} else {
  Test-Psql
  $script:ResolvedDatabaseUrl = Get-DatabaseUrl
  if ([string]::IsNullOrWhiteSpace($script:ResolvedDatabaseUrl)) {
    throw "DATABASE_URL is missing. Set it in the environment, pass -DatabaseUrl, provide -EnvPath, or re-run with -UseDockerCompose."
  }
}

$staleInterval = "$StaleMinutes minutes"
$recentInterval = "$RecentHours hours"

$sql = @"
\pset pager off
\echo === sender_state_report ===
select
  now() as checked_at,
  current_database() as database_name,
  current_user as database_user,
  inet_server_addr() as server_addr,
  inet_server_port() as server_port;

\echo === stale_sending_batches ===
select
  id,
  user_id,
  learning_date,
  scheduled_for,
  status,
  attempt_count,
  locked_at,
  lock_owner,
  last_error
from exposure_batches
where status = 'sending'
  and locked_at < now() - interval '$staleInterval'
order by locked_at asc, scheduled_for asc
limit 50;

\echo === failed_recent_batches ===
select
  id,
  user_id,
  learning_date,
  scheduled_for,
  status,
  attempt_count,
  last_error,
  updated_at
from exposure_batches
where status = 'failed'
  and updated_at >= now() - interval '$recentInterval'
order by updated_at desc, scheduled_for desc
limit 50;

\echo === due_scheduled_batches ===
select
  b.id,
  b.user_id,
  u.status as user_status,
  b.learning_date,
  b.scheduled_for,
  b.scheduled_local_time,
  b.item_count,
  b.attempt_count
from exposure_batches b
join users u on u.id = b.user_id
where b.status = 'scheduled'
  and b.scheduled_for <= now()
order by b.scheduled_for asc, b.id asc
limit 50;

\echo === duplicate_telegram_message_ids ===
select
  telegram_message_id,
  count(*) as batch_count,
  string_agg(id, ', ' order by id) as batch_ids
from exposure_batches
where telegram_message_id is not null
group by telegram_message_id
having count(*) > 1
order by batch_count desc, telegram_message_id asc;

\echo === duplicate_idempotency_keys ===
select
  idempotency_key,
  count(*) as batch_count,
  string_agg(id, ', ' order by id) as batch_ids
from exposure_batches
group by idempotency_key
having count(*) > 1
order by batch_count desc, idempotency_key asc;

\echo === batch_item_count_mismatches ===
select
  b.id,
  b.user_id,
  b.learning_date,
  b.status,
  b.item_count as batch_item_count,
  count(i.id) as actual_item_rows
from exposure_batches b
left join exposure_batch_items i on i.batch_id = b.id
group by b.id, b.user_id, b.learning_date, b.status, b.item_count
having b.item_count <> count(i.id)
order by b.learning_date desc, b.id asc
limit 50;

\echo === batch_sequence_gaps ===
select
  batch_id,
  count(*) as item_rows,
  min(sequence) as min_sequence,
  max(sequence) as max_sequence,
  count(distinct sequence) as distinct_sequences
from exposure_batch_items
group by batch_id
having min(sequence) <> 1
  or max(sequence) <> count(*)
  or count(distinct sequence) <> count(*)
order by batch_id asc
limit 50;

\echo === max_pings_violations ===
select
  b.user_id,
  b.learning_date,
  count(*) as sent_batches,
  s.max_pings_per_day
from exposure_batches b
join user_settings s on s.user_id = b.user_id
where b.status = 'sent'
group by b.user_id, b.learning_date, s.max_pings_per_day
having count(*) > s.max_pings_per_day
order by b.learning_date desc, b.user_id asc;

\echo === allowed_window_violation_candidates ===
select
  b.id,
  b.user_id,
  b.learning_date,
  b.scheduled_local_time,
  s.allowed_window_start,
  s.allowed_window_end,
  b.status,
  b.sent_at
from exposure_batches b
join user_settings s on s.user_id = b.user_id
where b.status in ('scheduled', 'sending', 'sent')
  and (
    b.scheduled_local_time < s.allowed_window_start
    or b.scheduled_local_time > s.allowed_window_end
  )
order by b.learning_date desc, b.scheduled_local_time asc
limit 50;

\echo === paused_or_blocked_due_batches ===
select
  b.id,
  b.user_id,
  u.status as user_status,
  b.learning_date,
  b.scheduled_for,
  b.status,
  b.attempt_count
from exposure_batches b
join users u on u.id = b.user_id
where b.status in ('scheduled', 'sending')
  and b.scheduled_for <= now()
  and u.status <> 'active'
order by b.scheduled_for asc, b.id asc
limit 50;

\echo === repeated_attempt_or_operator_review_batches ===
select
  id,
  user_id,
  learning_date,
  scheduled_for,
  status,
  attempt_count,
  last_error,
  updated_at
from exposure_batches
where attempt_count > 1
  or last_error like 'blocked:%'
  or last_error like 'rate_limited:%'
order by updated_at desc, scheduled_for desc
limit 50;
"@

$riskSql = @"
select
  (
    select count(*)
    from exposure_batches
    where status = 'sending'
      and locked_at < now() - interval '$staleInterval'
  )
  + (
    select count(*)
    from (
      select telegram_message_id
      from exposure_batches
      where telegram_message_id is not null
      group by telegram_message_id
      having count(*) > 1
    ) duplicate_messages
  )
  + (
    select count(*)
    from (
      select idempotency_key
      from exposure_batches
      group by idempotency_key
      having count(*) > 1
    ) duplicate_idempotency
  )
  + (
    select count(*)
    from (
      select b.id
      from exposure_batches b
      left join exposure_batch_items i on i.batch_id = b.id
      group by b.id, b.item_count
      having b.item_count <> count(i.id)
    ) item_mismatch
  )
  + (
    select count(*)
    from (
      select batch_id
      from exposure_batch_items
      group by batch_id
      having min(sequence) <> 1
        or max(sequence) <> count(*)
        or count(distinct sequence) <> count(*)
    ) sequence_gap
  )
  + (
    select count(*)
    from (
      select b.user_id, b.learning_date
      from exposure_batches b
      join user_settings s on s.user_id = b.user_id
      where b.status = 'sent'
      group by b.user_id, b.learning_date, s.max_pings_per_day
      having count(*) > s.max_pings_per_day
    ) max_pings
  )
  + (
    select count(*)
    from exposure_batches b
    join user_settings s on s.user_id = b.user_id
    where b.status in ('scheduled', 'sending', 'sent')
      and (
        b.scheduled_local_time < s.allowed_window_start
        or b.scheduled_local_time > s.allowed_window_end
      )
  )
  + (
    select count(*)
    from exposure_batches b
    join users u on u.id = b.user_id
    where b.status in ('scheduled', 'sending')
      and b.scheduled_for <= now()
      and u.status <> 'active'
  )
  + (
    select count(*)
    from exposure_batches
    where attempt_count > 1
      or last_error like 'blocked:%'
      or last_error like 'rate_limited:%'
  ) as risk_count;
"@

$sqlPath = Join-Path ([System.IO.Path]::GetTempPath()) "language-noti-sender-state.sql"
$riskSqlPath = Join-Path ([System.IO.Path]::GetTempPath()) "language-noti-sender-risk-count.sql"
$sql | Set-Content -LiteralPath $sqlPath -Encoding UTF8
$riskSql | Set-Content -LiteralPath $riskSqlPath -Encoding UTF8

try {
  $report = Invoke-SqlFile $sqlPath
  $psqlExit = $LASTEXITCODE
  Write-OutputText $report
  if ($psqlExit -ne 0) {
    exit $psqlExit
  }

  if ($FailOnRisk) {
    $riskOutput = Invoke-SqlFile $riskSqlPath -TuplesOnly
    $riskExit = $LASTEXITCODE
    if ($riskExit -ne 0) {
      Write-Output $riskOutput
      exit $riskExit
    }

    $riskCount = [int]($riskOutput.Trim())
    if ($riskCount -gt 0) {
      Write-Error "Sender state risks found: $riskCount. Inspect the report before running send:once or recurring scheduling."
      exit 2
    }
  }
} finally {
  Remove-Item -LiteralPath $sqlPath -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $riskSqlPath -ErrorAction SilentlyContinue
}
