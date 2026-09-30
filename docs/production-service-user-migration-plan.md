# Production Service User Migration Plan

Status: draft — planning only

## Objective

Move the production scheduler from Jude's `systemd --user` timer to a dedicated system service user and a system-level `systemd` timer.

The migration must preserve the current user-local timezone behavior, UTC schedule storage, idempotent planning, and sender safety checks.

## Current State

- The production scheduler runs as `jude` through `language-noti-scheduler.timer`.
- The timer runs once per minute and invokes `plan:once` followed by `send:once`.
- The current user timer requires `Linger=yes` to survive logout and reboot independently.
- The scheduler is live for the current allowlisted users.
- The historical `language-noti-pilot.timer` remains disabled.

## Target State

Create a dedicated non-login system user:

```text
language-noti
```

Use the following layout:

```text
/opt/language-noti/current/                 application files
/etc/language-noti/runtime.env              protected runtime secrets
/etc/systemd/system/language-noti-scheduler.service
/etc/systemd/system/language-noti-scheduler.timer
/run/language-noti/                          runtime lock files
```

The system service must run with `User=language-noti` and must not depend on a login session, `HOME`, NVM, or user-level systemd.

## Implementation Plan

### 1. Prepare an isolated branch

- Create a feature branch and separate worktree.
- Keep the live user timer running until the replacement has passed offline validation.
- Do not use the live `.env` or live Telegram token in unit tests.

### 2. Provision the service account and directories

- Create the `language-noti` system user with a non-login shell.
- Install application code under `/opt/language-noti/current`.
- Make application files root-owned and readable by `language-noti`.
- Create `/etc/language-noti/runtime.env` with `root:language-noti` ownership and mode `640`.
- Create `/run/language-noti` through systemd or tmpfiles with service-user ownership.
- Verify that the service user can read the application and runtime environment but cannot modify the deployed code.

### 3. Make the runner system-service compatible

Update `scripts/run-production-scheduler.sh` so it can run without Jude's login environment:

- accept an explicit environment-file path from systemd;
- use explicit system Node.js and npm paths;
- avoid NVM and home-directory assumptions;
- place the overlap lock under `/run/language-noti`;
- retain the planner-first, sender-always-attempted behavior;
- keep nonzero exit status when either planning or sending fails.

Install Node.js 22+ in a system path before enabling the service. Do not point the system service at Jude's NVM installation.

### 4. Add system-level units

Create and validate:

```ini
# /etc/systemd/system/language-noti-scheduler.service
[Service]
Type=oneshot
User=language-noti
Group=language-noti
WorkingDirectory=/opt/language-noti/current
EnvironmentFile=/etc/language-noti/runtime.env
ExecStart=/opt/language-noti/current/scripts/run-production-scheduler.sh
NoNewPrivileges=true
PrivateTmp=true
TimeoutStartSec=120
```

```ini
# /etc/systemd/system/language-noti-scheduler.timer
[Timer]
OnBootSec=1min
OnUnitInactiveSec=1min
AccuracySec=5s
Persistent=false
Unit=language-noti-scheduler.service
```

Keep `Persistent=false` so downtime does not replay missed ticks or create burst delivery.

### 5. Validate before cutover

Run the following without changing the live timer:

```bash
bash -n scripts/run-production-scheduler.sh
npm run build
npm test
npm run static:audit
systemd-analyze verify language-noti-scheduler.service language-noti-scheduler.timer
```

Also verify:

- service-user permissions for the application and environment file;
- Node.js and npm versions;
- unit environment loading;
- overlap locking;
- planner failure followed by sender execution;
- no unresolved repository paths in rendered units.

### 6. Perform the live cutover

Before switching, inspect the live database:

```bash
./scripts/check-sender-state.sh --env .env --fail-on-risk
```

Confirm there are no `sending`, failed, or due batches requiring operator review.

Then switch exactly once:

```bash
systemctl --user disable --now language-noti-scheduler.timer
sudo systemctl daemon-reload
sudo systemctl enable --now language-noti-scheduler.timer
```

Do not leave both timers enabled. The replacement service must be started only after the user timer has stopped.

### 7. Verify live operation

```bash
sudo systemctl is-enabled language-noti-scheduler.timer
sudo systemctl is-active language-noti-scheduler.timer
sudo systemctl list-timers language-noti-scheduler.timer
sudo journalctl -u language-noti-scheduler.service -n 100 --no-pager
```

Verify in PostgreSQL:

- current active users are planned according to their own IANA timezones;
- `scheduled_for` is stored as the correct UTC instant;
- repeated ticks produce zero duplicate idempotency keys;
- due batches are claimed and recorded exactly once;
- no stale locks, failed batches, window violations, or max-ping violations appear.

The first production tick must be checked for both planner results and sender results. A successful idle tick is expected to report no due batch when all created slots are in the future.

### 8. Verify reboot and logout behavior

- Confirm the system timer remains enabled after the user logs out.
- Reboot only after the first live cutover has been verified and a rollback window is available.
- After reboot, confirm the timer is active and the service has completed a successful tick.
- Confirm `Linger` is no longer required for the scheduler.

## Security Requirements

- Do not copy `DATABASE_URL` or `TELEGRAM_BOT_TOKEN` into a unit file.
- Keep secrets in `/etc/language-noti/runtime.env` with restrictive ownership and mode.
- Use a non-login service user with no SSH access.
- Keep deployed source read-only to the service user where possible.
- Retain `NoNewPrivileges=true` and `PrivateTmp=true`.
- Add `ProtectSystem` and related hardening only after verifying that Prisma, Node, and the runner need no additional writable paths.

## Rollback

If the system service fails:

```bash
sudo systemctl disable --now language-noti-scheduler.timer
systemctl --user enable --now language-noti-scheduler.timer
```

Then inspect:

```bash
./scripts/check-sender-state.sh --env .env --fail-on-risk
journalctl --user -u language-noti-scheduler.service -n 100 --no-pager
sudo journalctl -u language-noti-scheduler.service -n 100 --no-pager
```

Do not delete or rewrite existing batches during rollback. The existing idempotency keys make returning to the previous runner safe after the replacement timer has stopped.

## Acceptance Criteria

- The system timer is enabled and active without `systemd --user`.
- The service runs as `language-noti`, not `jude`.
- The service starts after reboot without a login session.
- The scheduler creates no duplicate batches across repeated ticks.
- User-local dates and notification times remain correct for Seoul and Mexico City users.
- Due batches are sent and persisted without unrecorded outcomes.
- Sender risk diagnostics remain clean.
- The old user timer is disabled.
- `Linger` is not needed for production scheduler continuity.

## Scope Boundary

This migration covers the production planner and sender scheduler. Telegram polling and the admin page may be migrated to the same service-user model later, but they are separate cutovers and should not be changed in the same first migration window.
