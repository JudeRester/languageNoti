#!/usr/bin/env bash

set -o pipefail

repo_root() {
  local source_dir
  source_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
  cd -- "$source_dir/../.." && pwd
}

psql_database_url() {
  local url="$1"
  local base query part
  local -a kept=()
  local -a parts=()

  if [[ "$url" != *"?"* ]]; then
    printf '%s\n' "$url"
    return
  fi

  base="${url%%\?*}"
  query="${url#*\?}"
  IFS='&' read -r -a parts <<<"$query"
  for part in "${parts[@]}"; do
    [[ "$part" == schema=* ]] && continue
    [[ -n "$part" ]] && kept+=("$part")
  done

  if ((${#kept[@]} == 0)); then
    printf '%s\n' "$base"
  else
    local joined
    joined="$(IFS='&'; printf '%s' "${kept[*]}")"
    printf '%s?%s\n' "$base" "$joined"
  fi
}

load_env_file() {
  local path="${1:-.env}"
  local line name value

  if [[ ! -f "$path" ]]; then
    printf 'Env file not found: %s\n' "$path" >&2
    return 1
  fi

  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    [[ "$line" =~ ^[[:space:]]*$ ]] && continue
    [[ "$line" =~ ^[[:space:]]*# ]] && continue
    if [[ "$line" != *=* ]]; then
      printf 'Ignoring malformed env line in %s: %s\n' "$path" "$line" >&2
      continue
    fi

    name="${line%%=*}"
    value="${line#*=}"
    name="${name#"${name%%[![:space:]]*}"}"
    name="${name%"${name##*[![:space:]]}"}"
    value="${value#"${value%%[![:space:]]*}"}"
    value="${value%"${value##*[![:space:]]}"}"

    if [[ ! "$name" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]]; then
      printf 'Ignoring invalid env name in %s: %s\n' "$path" "$name" >&2
      continue
    fi
    if [[ ${#value} -ge 2 && "$value" == \"*\" ]]; then
      value="${value:1:${#value}-2}"
    elif [[ ${#value} -ge 2 && "$value" == \'*\' ]]; then
      value="${value:1:${#value}-2}"
    fi

    printf -v "$name" '%s' "$value"
    export "$name"
  done < "$path"

  if [[ -n "${DATABASE_URL:-}" ]]; then
    PSQL_DATABASE_URL="$(psql_database_url "$DATABASE_URL")"
    export PSQL_DATABASE_URL
  fi
}

command_version() {
  local name="$1"
  shift
  "$name" "$@" 2>&1 | head -n 1 | sed -E 's/[^0-9]*([0-9]+(\.[0-9]+){0,2}).*/\1/'
}

version_major() {
  local version="$1"
  printf '%s\n' "${version%%.*}"
}

json_bool() {
  [[ "$1" == "true" ]] && printf 'true' || printf 'false'
}

require_jq() {
  if ! command -v jq >/dev/null 2>&1; then
    printf 'jq 1.6+ is required by the Linux runtime scripts.\n' >&2
    return 1
  fi
}

absolute_path() {
  local path="$1"
  if command -v realpath >/dev/null 2>&1; then
    realpath -m -- "$path"
  else
    (cd -- "$(dirname -- "$path")" && printf '%s/%s\n' "$PWD" "$(basename -- "$path")")
  fi
}

redact_file() {
  local path="$1"
  local value
  [[ -f "$path" ]] || return 0
  for value in "${DATABASE_URL:-}" "${PSQL_DATABASE_URL:-}" "${TELEGRAM_BOT_TOKEN:-}"; do
    [[ -n "$value" ]] || continue
    VALUE_TO_REDACT="$value" perl -0pi -e 's/\Q$ENV{VALUE_TO_REDACT}\E/[REDACTED]/g' "$path"
  done
}

# ripgrep compatibility shim
#
# The install, precheck, and audit scripts were written against ripgrep (`rg`).
# When `rg` is absent, every `if rg -q ...` condition evaluates false instead of
# erroring. That silently bypassed the install-time forbidden-send-path guard in
# install-bot-service.sh and made static-contract-audit.sh report every contract
# check as a false "mismatch". This shim maps the flags those scripts actually
# use onto POSIX `grep -E` so the checks keep their intended meaning.
#
# Only defined when the real ripgrep is unavailable; a present `rg` always wins.
if ! command -v rg >/dev/null 2>&1; then
  rg() {
    local -a opts=()
    local -a files=()
    local pattern=""
    local have_pattern=false
    local end_of_opts=false
    local arg

    while (($# > 0)); do
      arg="$1"
      shift
      if [[ "$end_of_opts" == false ]]; then
        case "$arg" in
          --)
            end_of_opts=true
            continue
            ;;
          -q | --quiet)
            opts+=(-q)
            continue
            ;;
          -c | --count)
            opts+=(-c)
            continue
            ;;
          -n | --line-number)
            opts+=(-n)
            continue
            ;;
          -i | --ignore-case)
            opts+=(-i)
            continue
            ;;
          -l | --files-with-matches)
            opts+=(-l)
            continue
            ;;
          -*)
            # Ignore ripgrep-only flags that have no bearing on these checks.
            continue
            ;;
        esac
      fi

      if [[ "$have_pattern" == false ]]; then
        pattern="$arg"
        have_pattern=true
      else
        files+=("$arg")
      fi
    done

    # ripgrep accepts \xHH escapes in patterns; grep -E does not. Translate the
    # backtick escape used by the documentation audits.
    pattern="${pattern//\\x60/\`}"

    grep -E ${opts[@]+"${opts[@]}"} -- "$pattern" ${files[@]+"${files[@]}"}
  }
fi
