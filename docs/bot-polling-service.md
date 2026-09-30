# Telegram Bot Polling Service

Status: active

## Scope

`language-noti-bot.service` keeps Telegram command and callback long polling alive under the Linux systemd user manager. It starts only `src/main.ts` through the explicit `npm run bot:poll` entrypoint.

The unit does not run `plan:once`, `send:once`, `exposure:once`, cron, or a timer. Automatic exposure work belongs to the separate [Production Exposure Scheduler](./production-scheduler.md).

## Install

From the repository root:

```bash
npm run bot:service:install
```

The installer renders the repository-specific unit to:

```text
~/.config/systemd/user/language-noti-bot.service
```

It reads runtime secrets from the protected repository `.env` through the existing Bash loader; credentials are not copied into the unit. The current unit explicitly enables the already-accepted multilingual command surface for the active German-to-Korean profile.

## Operate

```bash
systemctl --user is-active language-noti-bot.service
npm run bot:service:status
journalctl --user -u language-noti-bot.service -n 50 --no-pager
systemctl --user restart language-noti-bot.service
systemctl --user stop language-noti-bot.service
```

The application handles `SIGTERM`, stops Grammy polling, and disconnects Prisma. A nonzero exit is restarted after five seconds; an intentional `systemctl stop` is not.

## Session And Reboot Boundary

The enabled user unit survives terminal closure while the user's systemd manager remains active. If `loginctl show-user "$USER" -p Linger` reports `Linger=no`, the manager may stop after the final login session ends and does not provide guaranteed post-logout or reboot startup.

Enabling linger is an explicit host-administration decision:

```bash
sudo loginctl enable-linger "$USER"
```

The installer never changes linger automatically. Confirm the host's security and resource policy before enabling it.

## Verify Polling Without Sending

```bash
systemctl --user is-enabled language-noti-bot.service
systemctl --user is-active language-noti-bot.service
systemctl --user show language-noti-bot.service -p MainPID -p NRestarts
systemctl --user list-timers --all
```

Expected:

- the polling unit is enabled and active;
- `MainPID` is nonzero and stable;
- recent logs contain the application boot line and no restart loop;
- the polling installer itself creates no planner or sender timer; the separately accepted one-user pilot timer, when active, must match [One-User Pilot Coordinator](./pilot-coordinator.md).

Telegram `/help` or `/today` can verify interaction without planning or sending exposure. Do not use `send:once` as a health check.

## Remove

```bash
systemctl --user disable --now language-noti-bot.service
rm ~/.config/systemd/user/language-noti-bot.service
systemctl --user daemon-reload
```

Removal stops polling only. It does not alter PostgreSQL data or Telegram configuration.
