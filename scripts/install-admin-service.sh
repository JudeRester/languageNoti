#!/usr/bin/env bash

set -euo pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "$script_dir/lib/common.sh"

root="$(repo_root)"
template="$root/deploy/systemd/language-noti-admin.service.in"
unit_name="language-noti-admin.service"
unit_dir="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
unit_path="$unit_dir/$unit_name"

if [[ ! -s "$root/.env" ]]; then
  printf 'Runtime env file is missing or empty: %s/.env\n' "$root" >&2
  exit 1
fi
if [[ ! -s "$template" ]]; then
  printf 'Service template is missing or empty: %s\n' "$template" >&2
  exit 1
fi
if ! command -v systemctl >/dev/null 2>&1; then
  printf 'systemctl is required to install the user service.\n' >&2
  exit 1
fi

# The admin server fails closed without a strong token, but catch the common
# misconfiguration here so the unit is not installed in a broken state.
if ! grep -qE '^ADMIN_TOKEN=.+' "$root/.env"; then
  printf 'ADMIN_TOKEN is not set in %s/.env. The admin server refuses to start without it.\n' "$root" >&2
  exit 1
fi

mkdir -p "$unit_dir"
tmp_unit="$(mktemp "$unit_dir/.${unit_name}.XXXXXX")"
cleanup() {
  rm -f -- "$tmp_unit"
}
trap cleanup EXIT

escaped_root="$(printf '%s' "$root" | sed 's/[\\&|]/\\&/g')"
sed "s|@REPO_ROOT@|$escaped_root|g" "$template" > "$tmp_unit"

if rg -q '@REPO_ROOT@|plan:once|send:once|exposure:once' "$tmp_unit"; then
  printf 'Rendered unit contains an unresolved placeholder or a forbidden send path.\n' >&2
  exit 1
fi

install -m 600 "$tmp_unit" "$unit_path"
systemctl --user daemon-reload
systemctl --user enable --now "$unit_name"

printf 'Installed and started %s\n' "$unit_path"
systemctl --user is-active "$unit_name"
