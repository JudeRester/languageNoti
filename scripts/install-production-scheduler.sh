#!/usr/bin/env bash

set -euo pipefail
umask 077

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/lib/common.sh
source "$script_dir/lib/common.sh"

root="$(repo_root)"
unit_dir="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
service_name="language-noti-scheduler.service"
timer_name="language-noti-scheduler.timer"
service_template="$root/deploy/systemd/$service_name.in"
timer_template="$root/deploy/systemd/$timer_name.in"

for path in "$root/.env" "$service_template" "$timer_template"; do
  if [[ ! -s "$path" ]]; then
    printf 'Required production scheduler file is missing or empty: %s\n' "$path" >&2
    exit 1
  fi
done

if systemctl --user is-active --quiet language-noti-pilot.timer; then
  printf 'Refusing to install while language-noti-pilot.timer is active. Disable the historical pilot timer first.\n' >&2
  exit 1
fi

mkdir -p "$unit_dir"
escaped_root="$(printf '%s' "$root" | sed 's/[\&|]/\\&/g')"

render_unit() {
  local template="$1" destination="$2" tmp
  tmp="$(mktemp "$unit_dir/.scheduler-unit.XXXXXX")"
  sed "s|@REPO_ROOT@|$escaped_root|g" "$template" > "$tmp"
  if grep -q '@REPO_ROOT@' "$tmp"; then
    printf 'Rendered scheduler unit contains an unresolved repository path: %s\n' "$template" >&2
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

printf 'Installed production scheduler units in %s\n' "$unit_dir"
systemctl --user is-enabled "$timer_name"
systemctl --user is-active "$timer_name"
