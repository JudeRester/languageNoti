#!/usr/bin/env bash

set -euo pipefail
umask 077

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "$script_dir/lib/common.sh"

root="$(repo_root)"
unit_dir="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
service_name="language-noti-pilot.service"
timer_name="language-noti-pilot.timer"
service_template="$root/deploy/systemd/$service_name.in"
timer_template="$root/deploy/systemd/$timer_name.in"

for path in "$root/.env" "$service_template" "$timer_template"; do
  if [[ ! -s "$path" ]]; then
    printf 'Required pilot coordinator file is missing or empty: %s\n' "$path" >&2
    exit 1
  fi
done

mkdir -p "$unit_dir"
escaped_root="$(printf '%s' "$root" | sed 's/[\\&|]/\\&/g')"

render_unit() {
  local template="$1" destination="$2" tmp
  tmp="$(mktemp "$unit_dir/.pilot-unit.XXXXXX")"
  sed "s|@REPO_ROOT@|$escaped_root|g" "$template" > "$tmp"
  if grep -Eq '@REPO_ROOT@|exposure:once|send:once' "$tmp"; then
    printf 'Rendered pilot unit contains an unresolved or forbidden path: %s\n' "$template" >&2
    rm -f -- "$tmp"
    return 1
  fi
  install -m 600 "$tmp" "$destination"
  rm -f -- "$tmp"
}

render_unit "$service_template" "$unit_dir/$service_name"
render_unit "$timer_template" "$unit_dir/$timer_name"

systemctl --user daemon-reload
systemctl --user enable --now "$timer_name"
systemctl --user start "$service_name"

printf 'Installed pilot coordinator units in %s\n' "$unit_dir"
systemctl --user is-enabled "$timer_name"
systemctl --user is-active "$timer_name"
