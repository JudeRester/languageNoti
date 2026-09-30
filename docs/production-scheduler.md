# Production Exposure Scheduler

Status: active

## Scope

`language-noti-scheduler.timer` runs the user-local exposure planner and due-batch sender for every active user. It is separate from Telegram long polling and from the closed one-user pilot coordinator.

Every invocation:

1. acquires a non-blocking host lock;
2. runs `plan:once` for each active user's current local date;
3. runs `send:once` even if planning failed, so an unrelated planning error does not strand existing due batches;
4. exits nonzero when either phase fails, leaving the failure in the systemd journal.

The timer runs one minute after the previous invocation finishes. `Persistent=false` prevents missed ticks from being replayed after downtime.

## Safety Properties

- User dates and allowed windows use each user's stored IANA timezone.
- Planned send instants are persisted in UTC.
- Unique idempotency keys prevent duplicate batches for the same profile revision, local date, and slot.
- The sender rechecks user status, local date, allowed window, active profile revision, and daily ping cap.
- `FOR UPDATE SKIP LOCKED` prevents concurrent claims.
- The sender processes at most ten due batches per invocation.
- `flock` rejects overlap with a manually invoked coordinator.
- A planning failure does not block sending already valid due batches.
- The historical `language-noti-pilot.timer` must remain inactive.

The scheduler does not move elapsed slots or burst-send missed local dates. A timezone or settings change does not rewrite batches that were already planned; inspect and deliberately disposition those batches before changing an active user's schedule policy.

## Install And Activate

The following command writes the rendered user units, reloads systemd, and immediately enables the production timer:

```bash
npm run scheduler:service:install
```

Installed units:

```text
~/.config/systemd/user/language-noti-scheduler.service
~/.config/systemd/user/language-noti-scheduler.timer
```

The units contain the repository path, not database or Telegram credentials. Runtime secrets remain in the protected repository `.env`.

## Operate

```bash
npm run scheduler:service:status
systemctl --user list-timers language-noti-scheduler.timer
journalctl --user -u language-noti-scheduler.service -n 100 --no-pager
```

A successful idle tick reports that existing daily plans were skipped and that no due batch was found. A due tick records the Telegram send result and persisted message ID.

## Stop

Stopping the timer prevents new automatic invocations:

```bash
systemctl --user disable --now language-noti-scheduler.timer
systemctl --user stop language-noti-scheduler.service
```

Stopping it does not delete scheduled batches. Inspect open batches before re-enabling:

```bash
./scripts/check-sender-state.sh --env .env --fail-on-risk
```

## Session And Reboot Boundary

This is a systemd user timer. It survives terminal closure while the user's systemd manager remains active. Reboot-independent execution requires linger:

```bash
loginctl show-user "$USER" -p Linger
```

The installer does not change linger. Enable, verify, and reverse linger only through
[systemd User Service Linger Operations Guide](./user-service-linger-runbook.md).
