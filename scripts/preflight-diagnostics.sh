#!/usr/bin/env bash

set -u -o pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "$script_dir/lib/common.sh"

env_path=".env"
json_output=false

usage() {
  cat <<'EOF'
Usage: ./scripts/preflight-diagnostics.sh [--env PATH] [--json]

Checks the Linux runtime prerequisites. Docker is reported as optional;
PostgreSQL access through DATABASE_URL and the psql client are the runtime contract.
EOF
}

while (($# > 0)); do
  case "$1" in
    --env) env_path="${2:?--env requires a path}"; shift 2 ;;
    --json) json_output=true; shift ;;
    -h|--help) usage; exit 0 ;;
    *) printf 'Unknown argument: %s\n' "$1" >&2; usage >&2; exit 2 ;;
  esac
done

if ! command -v jq >/dev/null 2>&1; then
  printf 'Required diagnostic dependency missing: jq 1.6+\n' >&2
  exit 1
fi

checks='[]'
add_check() {
  local name="$1" ok="$2" status="$3" detail="$4" required="$5" action="${6:-}"
  checks="$(jq -c \
    --arg name "$name" \
    --argjson ok "$ok" \
    --arg status "$status" \
    --arg detail "$detail" \
    --argjson required "$required" \
    --arg action "$action" \
    '. + [{name:$name,ok:$ok,status:$status,detail:$detail,required:$required,action:$action}]' <<<"$checks")"
}

check_command_version() {
  local name="$1" minimum_major="$2" required="$3" action="$4"
  if ! command -v "$name" >/dev/null 2>&1; then
    add_check "$name" false missing "$name is not on PATH." "$required" "$action"
    return
  fi
  local version major
  version="$(command_version "$name" --version)"
  major="$(version_major "$version")"
  if [[ "$major" =~ ^[0-9]+$ ]] && ((major >= minimum_major)); then
    add_check "$name" true ok "version $version, required major >= $minimum_major" "$required"
  else
    add_check "$name" false too-old "version ${version:-unknown}, required major >= $minimum_major" "$required" "$action"
  fi
}

bash_major="${BASH_VERSINFO[0]}"
if ((bash_major >= 5)); then
  add_check bash true ok "version $BASH_VERSION, required major >= 5" true
else
  add_check bash false too-old "version $BASH_VERSION, required major >= 5" true "Upgrade Bash to version 5 or newer."
fi

check_command_version node 22 true "Install Node.js 22+ and reopen the shell."
check_command_version npm 10 true "Install npm 10+ with Node.js 22+."
check_command_version psql 16 true "Install the PostgreSQL 16 client package and ensure psql is on PATH."
check_command_version jq 1 true "Install jq 1.6 or newer."

if command -v git >/dev/null 2>&1; then
  add_check git true ok "$(git --version)" true
else
  add_check git false missing "git is not on PATH." true "Install Git."
fi

if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  add_check docker-compose true optional "Docker Compose is available as an optional local PostgreSQL provider." false
else
  add_check docker-compose false optional-missing "Docker is not installed; this is acceptable when DATABASE_URL points to a reachable PostgreSQL 16 database." false "Use a host or remote PostgreSQL 16 database, or install Docker only if desired."
fi

database_url=""
psql_url=""
telegram_token=""
if [[ -f "$env_path" ]]; then
  add_check env-file true ok "Found $env_path." true
  if load_env_file "$env_path" >/dev/null 2>&1; then
    database_url="${DATABASE_URL:-}"
    telegram_token="${TELEGRAM_BOT_TOKEN:-}"
  fi
else
  add_check env-file false missing "Create $env_path from .env.example." true "Run: cp .env.example .env, then edit .env."
fi

if [[ -z "$database_url" ]]; then
  add_check DATABASE_URL false missing "DATABASE_URL is missing." true "Set DATABASE_URL to a PostgreSQL 16 database in .env."
elif [[ "$database_url" == *replace-me* ]]; then
  add_check DATABASE_URL false placeholder "DATABASE_URL still contains the replace-me password." true "Create or select a PostgreSQL application role and replace the password in .env."
elif [[ ! "$database_url" =~ ^postgres(ql)?:// ]]; then
  add_check DATABASE_URL false invalid "DATABASE_URL is not a PostgreSQL connection URL." true "Use a postgresql:// URL for the intended PostgreSQL 16 database."
else
  add_check DATABASE_URL true presence "DATABASE_URL is present." true
  psql_url="$(psql_database_url "$database_url")"
  if command -v psql >/dev/null 2>&1 && psql "$psql_url" -XAtqc 'SELECT 1' >/dev/null 2>&1; then
    add_check database-connection true reachable "PostgreSQL accepted a SELECT 1 query." false
  else
    add_check database-connection false unreachable "PostgreSQL is not reachable yet through DATABASE_URL." false "Start or select a PostgreSQL 16 database before migration and runtime capture."
  fi
fi

if [[ "$telegram_token" =~ ^[0-9]+:[A-Za-z0-9_-]{20,}$ && "$telegram_token" != "replace-me" ]]; then
  add_check TELEGRAM_BOT_TOKEN true shape "Token has the expected sandbox token shape." true
else
  add_check TELEGRAM_BOT_TOKEN false invalid "A non-placeholder Telegram sandbox bot token is required." true "Set TELEGRAM_BOT_TOKEN in .env."
fi

[[ -f prisma/migrations/20260612000000_init/migration.sql ]] \
  && add_check prisma-migration true presence "Initial migration exists." true \
  || add_check prisma-migration false missing "Initial migration is missing." true "Restore the Prisma migration."

[[ -f docker-compose.yml ]] \
  && add_check docker-compose-file true optional "Optional local PostgreSQL Compose file exists." false \
  || add_check docker-compose-file false optional-missing "Optional Docker Compose file is absent." false

[[ -f package-lock.json ]] \
  && add_check package-lock true presence "package-lock.json exists; npm ci is available." false \
  || add_check package-lock false missing "package-lock.json is missing; dependency installs are not reproducible." false "Generate and commit package-lock.json with Node.js 22/npm 10, then use npm ci."

required_failures="$(jq '[.[] | select(.required == true and .ok != true)] | length' <<<"$checks")"
ok=false
((required_failures == 0)) && ok=true
result="$(jq -n \
  --argjson ok "$ok" \
  --arg checkedAt "$(date --iso-8601=seconds)" \
  --arg envPath "$env_path" \
  --argjson checks "$checks" \
  '{ok:$ok,checkedAt:$checkedAt,envPath:$envPath,checks:$checks}')"

if [[ "$json_output" == true ]]; then
  jq . <<<"$result"
else
  printf 'Linux MVP runtime readiness\n\n'
  while IFS=$'\t' read -r ok_value required name status detail action; do
    if [[ "$ok_value" == true ]]; then marker=OK; elif [[ "$required" == true ]]; then marker=FAIL; else marker=WARN; fi
    printf '[%s] %s: %s - %s\n' "$marker" "$name" "$status" "$detail"
    [[ "$ok_value" == true || -z "$action" ]] || printf '      Next: %s\n' "$action"
  done < <(jq -r '.checks[] | [.ok,.required,.name,.status,.detail,.action] | @tsv' <<<"$result")
  printf '\nDocker status: optional. PostgreSQL 16 connectivity through DATABASE_URL is the requirement.\n'
  if [[ "$ok" == true ]]; then
    printf 'Ready for runtime verification commands.\n'
  else
    printf 'Not ready for runtime verification yet.\n'
  fi
fi

[[ "$ok" == true ]]
