# systemd User Service Linger Operations Guide

Status: active
Decision date: 2026-10-01

## Purpose

Keep the existing Telegram bot, admin page, and production scheduler running
through logout and reboot by keeping Jude's systemd user manager alive with
linger.

This is the current interim production decision. It preserves the existing
Node.js, TypeScript, tsx, npm, Prisma, and PostgreSQL stack. It does not introduce
a dedicated Linux service account, compile the application to a separate runtime,
or prune development dependencies.

The deferred service-account design is documented separately in
[Production Service User Migration Plan](./production-service-user-migration-plan.md).
Do not combine that draft with this procedure.

## Current Runtime Boundary

Observed on 2026-10-01:

| Item | State |
| --- | --- |
| Linux user | `jude`, UID 1000 |
| Linger | `no` |
| Bot | `language-noti-bot.service`: enabled and active |
| Admin | `language-noti-admin.service`: enabled and active |
| Scheduler | `language-noti-scheduler.timer`: enabled and active |
| Historical pilot | must remain disabled and inactive |
| Runtime | Node.js 22.23.1 from Jude's NVM |
| Code and dependencies | `/home/jude/langTi/languageNoti` |
| Secrets | repository `.env`, mode `600`, owner `jude:jude` |
| Scheduler replay | `Persistent=false`; missed ticks are not replayed |

The scheduler service is `Type=oneshot`. It normally becomes `inactive` after
a successful tick. Health is determined from the active timer and the last
service result, not from expecting the service itself to stay active.

## What Linger Changes

`loginctl enable-linger jude` tells systemd-logind to:

- start Jude's user manager during boot without an interactive login;
- keep the user manager alive after the final login session ends;
- start enabled user services and timers through their normal user targets.

Linger does not:

- run the processes as root;
- convert user units into system units;
- copy code, dependencies, or secrets out of Jude's home;
- repair a missing NVM installation, `node_modules`, repository, or `.env`;
- replay timer ticks missed while the machine was down;
- enable units that are currently disabled.

Every enabled user unit may start at boot after linger is enabled. On this host
that intentionally includes the bot, admin page, and production scheduler timer.

## Pre-Enable Gate

Run from the repository as Jude:

```bash
cd /home/jude/langTi/languageNoti

loginctl show-user jude -p Linger -p State -p RuntimePath
systemctl --user is-enabled \
  language-noti-bot.service \
  language-noti-admin.service \
  language-noti-scheduler.timer
systemctl --user is-active \
  language-noti-bot.service \
  language-noti-admin.service \
  language-noti-scheduler.timer

systemctl --user is-enabled language-noti-pilot.timer
systemctl --user is-active language-noti-pilot.timer
stat -c '%a %U:%G %n' .env
test -s "$HOME/.nvm/nvm.sh"
test -x "$HOME/.nvm/versions/node/v22.23.1/bin/node"
test -d node_modules
./scripts/check-sender-state.sh --env .env --fail-on-risk
```

Required result:

- the three production units are enabled;
- bot, admin, and scheduler timer are active;
- the pilot timer is disabled and inactive;
- `.env` is `600 jude:jude`;
- NVM, Node.js, and installed dependencies exist;
- sender diagnostics report no risk condition.

Back up the exact live commit remotely before relying on unattended reboot
recovery. Linger can restart only the files currently present on disk.

## Enable Linger

This changes host-level login management and requires an administrator:

```bash
sudo loginctl enable-linger jude
loginctl show-user jude -p Linger
```

Expected output:

```text
Linger=yes
```

Enabling linger does not require reinstalling healthy units. Reload and confirm
them explicitly:

```bash
systemctl --user daemon-reload
systemctl --user enable --now language-noti-bot.service
systemctl --user enable --now language-noti-admin.service
systemctl --user enable --now language-noti-scheduler.timer
```

Do not enable `language-noti-pilot.timer`.

## Immediate Verification

```bash
systemctl --user is-enabled \
  language-noti-bot.service \
  language-noti-admin.service \
  language-noti-scheduler.timer

systemctl --user is-active \
  language-noti-bot.service \
  language-noti-admin.service \
  language-noti-scheduler.timer

systemctl --user list-timers language-noti-scheduler.timer --no-pager

systemctl --user show language-noti-scheduler.service \
  -p Result \
  -p ExecMainStatus \
  -p ExecMainExitTimestamp

journalctl --user -u language-noti-bot.service -n 30 --no-pager
journalctl --user -u language-noti-admin.service -n 30 --no-pager
journalctl --user -u language-noti-scheduler.service -n 100 --no-pager
```

Expected scheduler state:

- timer: `enabled` and `active`;
- service: last `Result=success` and `ExecMainStatus=0`;
- service active state may be `inactive` between ticks;
- journal shows planner and sender completion without repeated failure.

## Logout Verification

Use two sessions so loss of the user manager cannot lock out observation.

1. In session A, record the next scheduler trigger and recent journal timestamp.
2. End every ordinary Jude login session.
3. Wait longer than one scheduler interval.
4. Reconnect as Jude in session B.
5. Verify that the timer and services did not restart merely because of the new
   login and that scheduler journal timestamps advanced while logged out.

```bash
loginctl show-user jude -p Linger -p State
systemctl --user show language-noti-bot.service -p ActiveEnterTimestamp -p NRestarts
systemctl --user show language-noti-admin.service -p ActiveEnterTimestamp -p NRestarts
systemctl --user list-timers language-noti-scheduler.timer --no-pager
journalctl --user -u language-noti-scheduler.service --since '-10 minutes' --no-pager
```

A host administrator can inspect the lingering manager without logging in as
Jude:

```bash
loginctl user-status jude
sudo -iu jude env XDG_RUNTIME_DIR=/run/user/1000 \
  systemctl --user status language-noti-scheduler.timer --no-pager
```

## Reboot Verification

Schedule reboot verification away from a due delivery and keep a rollback
operator available.

Before reboot:

```bash
cd /home/jude/langTi/languageNoti
./scripts/check-sender-state.sh --env .env --fail-on-risk
loginctl show-user jude -p Linger
systemctl --user list-timers language-noti-scheduler.timer --no-pager
```

After reboot and before making application changes:

```bash
loginctl show-user jude -p Linger -p State -p RuntimePath
systemctl --user is-active language-noti-bot.service
systemctl --user is-active language-noti-admin.service
systemctl --user is-active language-noti-scheduler.timer
systemctl --user show language-noti-scheduler.service \
  -p Result -p ExecMainStatus -p ExecMainExitTimestamp
journalctl --user -b -u language-noti-bot.service -n 50 --no-pager
journalctl --user -b -u language-noti-admin.service -n 50 --no-pager
journalctl --user -b -u language-noti-scheduler.service -n 100 --no-pager
```

Because the timer uses `Persistent=false`, it starts a new tick after boot and
does not replay every missed minute.

## Routine Operations

Check all production units:

```bash
systemctl --user status --no-pager \
  language-noti-bot.service \
  language-noti-admin.service \
  language-noti-scheduler.timer
```

Restart long-running processes after a code, dependency, or environment change:

```bash
systemctl --user restart language-noti-bot.service
systemctl --user restart language-noti-admin.service
```

For scheduler changes, stop automatic starts before modifying runtime files:

```bash
systemctl --user disable --now language-noti-scheduler.timer
systemctl --user stop language-noti-scheduler.service
```

Run validation and sender diagnostics, then re-enable the timer:

```bash
npm run build
npm test
npm run static:audit
./scripts/check-sender-state.sh --env .env --fail-on-risk
systemctl --user enable --now language-noti-scheduler.timer
```

## Emergency Stop

Stop automatic Telegram delivery first:

```bash
systemctl --user disable --now language-noti-scheduler.timer
systemctl --user stop language-noti-scheduler.service
```

Stop command and callback polling if necessary:

```bash
systemctl --user disable --now language-noti-bot.service
```

Stop the admin page if its network boundary is uncertain:

```bash
systemctl --user disable --now language-noti-admin.service
```

Linger can remain enabled while individual units are disabled.

## Disable Linger

Disabling linger alone does not delete or disable user units. Enabled units may
start again at the next interactive login. To end unattended operation, disable
the units first:

```bash
systemctl --user disable --now language-noti-scheduler.timer
systemctl --user disable --now language-noti-bot.service
systemctl --user disable --now language-noti-admin.service
sudo loginctl disable-linger jude
loginctl show-user jude -p Linger
```

Expected final output is `Linger=no`.

## Known Limitations

This is a practical interim design for the current small deployment, not process
isolation from Jude's account:

- all runtime files and secrets remain under Jude's home;
- all services share the same `.env` and therefore receive more secrets than
  each process needs;
- Node.js comes from Jude's NVM installation;
- the live working tree and `node_modules` are mutable deployment state;
- removing or changing the home directory, NVM version, dependencies, or
  repository can break the next boot;
- linger keeps every enabled Jude user unit eligible for unattended startup.

These limitations do not require replacing Prisma, rewriting in Python,
compiling to `dist/`, or pruning dependencies. Address them independently if
the service grows beyond the present operational boundary.
