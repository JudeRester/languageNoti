#!/usr/bin/env bash

set -euo pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "$script_dir/lib/common.sh"

env_path="${1:-.env}"
load_env_file "$env_path"

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  printf 'Loaded variables from %s for this process.\n' "$env_path"
  printf 'Use "source ./scripts/load-env.sh %s" to export them in the current shell.\n' "$env_path"
fi
