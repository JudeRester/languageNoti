#!/usr/bin/env bash

set -Eeuo pipefail
umask 077

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "$script_dir/lib/common.sh"

root="$(repo_root)"
env_file="${LANGUAGE_NOTI_ENV_FILE:-$root/.env}"
runtime_dir="${XDG_RUNTIME_DIR:-/tmp}"
lock_file="$runtime_dir/language-noti-production-scheduler.lock"

npm_bin="${SCHEDULER_NPM_BIN:-npm}"
flock_bin="${SCHEDULER_FLOCK_BIN:-flock}"

if [[ "$env_file" != /* ]]; then
  env_file="$(absolute_path "$env_file")"
fi
load_env_file "$env_file"

nvm_dir="${NVM_DIR:-$HOME/.nvm}"
if [[ -s "$nvm_dir/nvm.sh" ]]; then
  set +u
  # shellcheck disable=SC1090
  source "$nvm_dir/nvm.sh"
  set -u
fi

for command_name in node "$npm_bin" "$flock_bin"; do
  if ! command -v "$command_name" >/dev/null 2>&1; then
    printf '%s is required by the production scheduler.\n' "$command_name" >&2
    exit 1
  fi
done

for env_name in DATABASE_URL TELEGRAM_BOT_TOKEN; do
  if [[ -z "${!env_name:-}" ]]; then
    printf '%s is required by the production scheduler.\n' "$env_name" >&2
    exit 1
  fi
done

exec {lock_fd}>"$lock_file"
if ! "$flock_bin" -n "$lock_fd"; then
  printf 'Production scheduler skipped: another run holds %s.\n' "$lock_file"
  exit 0
fi

cd "$root"

plan_status=0
if "$npm_bin" run plan:once; then
  :
else
  plan_status=$?
fi

# Existing due batches must still be attempted when planning fails for another
# user. The sender has its own UTC due-time and user-local policy guards.
send_status=0
if "$npm_bin" run send:once; then
  :
else
  send_status=$?
fi

if ((plan_status != 0 || send_status != 0)); then
  printf 'Production scheduler failed (planner=%d, sender=%d).\n' "$plan_status" "$send_status" >&2
  exit 1
fi
