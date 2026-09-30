#!/usr/bin/env bash

set -euo pipefail
umask 077

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "$script_dir/lib/common.sh"

root="$(repo_root)"
env_file="${LANGUAGE_NOTI_ENV_FILE:-$root/.env}"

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

for command_name in node npm; do
  if ! command -v "$command_name" >/dev/null 2>&1; then
    printf '%s is required but was not found after environment setup.\n' "$command_name" >&2
    exit 1
  fi
done

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${ADMIN_TOKEN:?ADMIN_TOKEN is required for the admin server}"

cd "$root"
exec npm run admin:serve
