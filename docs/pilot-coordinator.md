# One-User Pilot Coordinator

Status: historical completed-run contract; timer disabled/inactive

## Why It Exists

Two earlier runs proved that a manually supervised single send can be correct but still fail to produce seven days of evidence. This coordinator closes the continuity gap without widening the product scope.

## Trigger Contract

- Trigger: systemd user timer `language-noti-pilot.timer`.
- Frequency: every five minutes while the user manager is running.
- Scope: exactly one active user, fixed to `Asia/Seoul`, with one active learning profile.
- Work per run: sender-risk audit, idempotent current-local-date planning, at most one due batch send, second sender-risk audit.
- Overlap: nonblocking `flock`; an overlapping run exits without work.
- Max send volume: one batch per run; the user's current `max_pings_per_day` is revalidated by the sender.
- Run boundary: 2026-08-27 through 2026-09-02 in `Asia/Seoul`; the first tick after the boundary disables the timer without planning or sending.
- Late policy: a due batch may be sent on a later five-minute tick only while it is still the same user-local date and inside the current allowed window. Prior-date and outside-window batches cannot be claimed.
- Downtime: `Persistent=false`; missed timer ticks are not replayed after downtime.
- Retry: no automatic retry of `failed`, stale `sending`, `sent_unrecorded`, or `failed_unrecorded` outcomes.
- Failure stop: any scope, preflight, sender-risk, planning, or sending failure disables and stops the timer before another automatic run or reboot.
- Evidence: systemd journal plus PostgreSQL batch/event/daily-state rows and the M46 daily evidence pack.

This acceptance was limited to the completed one-user pilot. It is not approval to reactivate the timer or operate publicly across users, arbitrary timezones, or self-service timezone changes.

## Install And Start — Requires New Authorization

```bash
npm run pilot:service:install
```

The installer enables the timer and immediately invokes one coordinator run. Do not execute it for the closed boundary. A future activation requires a new dated decision, an intended clean commit, and all runtime gates.

## Observe

```bash
systemctl --user is-enabled language-noti-pilot.timer
systemctl --user is-active language-noti-pilot.timer
systemctl --user list-timers language-noti-pilot.timer
npm run pilot:service:status
journalctl --user -u language-noti-pilot.service -n 100 --no-pager
```

## Stop

```bash
systemctl --user disable --now language-noti-pilot.timer
systemctl --user stop language-noti-pilot.service
```

If user opt-out or a product stop condition also applies, the user sends `/pause`. Stopping the pilot timer does not stop the independent Telegram command/callback polling service.

## Recovery

Do not restart the timer merely because it stopped. First run:

```bash
./scripts/check-sender-state.sh --env .env --fail-on-risk
systemctl --user status --no-pager language-noti-pilot.service
journalctl --user -u language-noti-pilot.service -n 100 --no-pager
```

Resolve the cause and write an M45 recovery note when a send outcome is ambiguous. Never reset or resend a stale `sending` batch without Telegram evidence and operator review.

## User-Manager Lifetime

A future unattended run requires the user manager to survive logout and reboot. Verify:

```bash
loginctl show-user "$USER" -p Linger
```

The expected unattended-pilot value is `Linger=yes`. Enabling linger is a deliberate host-level operation and is separate from installing the repository units.

With `Linger=no`, the timer may run only as an attended interim activation while the current user manager remains alive. Do not claim logout/reboot continuity, and check the timer before every represented date. If the user manager stops, preserve the missing date honestly and do not create a catch-up send.
