# Production Service User Migration Plan

Status: deferred and superseded for current operations - do not execute

Current decision (2026-10-01): retain the existing Node.js, TypeScript, tsx,
npm, Prisma, and PostgreSQL stack under systemd user services and enable linger
for Jude. This draft contains unapproved `dist/` and dependency-pruning scope and
must be rewritten before any future service-account migration. See
[systemd User Service Linger Operations Guide](./user-service-linger-runbook.md)
and [Architecture Review - 2026-10-01](./architecture-review-2026-10-01.md).

## Objective

Move the production scheduler from Jude's `systemd --user` timer to a dedicated
system account and system-level `systemd` timer. Preserve per-user IANA
timezones, UTC schedule storage, idempotent planning, and sender safety checks.

The migration is complete only after the system timer survives logout and reboot,
the old user timer is disabled, production delivery is verified, and rollback has
been reviewed against the deployed release.

## Current State and Release Blockers

- `language-noti-scheduler.timer` runs once per minute as `jude`.
- The runner calls `npm run plan:once` and then `npm run send:once`. It
  attempts the sender after planner failure and fails if either command fails.
- Node.js and npm exist only in Jude's NVM directory,
  `/home/jude/.nvm/versions/node/v22.23.1/bin`; `/usr/bin/node` is absent.
- `/home/jude` is not traversable by the proposed service account, and the live
  `.env` is owned by `jude` with mode `600`.
- The current build runs `tsc --noEmit`; jobs execute TypeScript through the
  development dependency `tsx`.
- The runner loads a repository `.env` by default. A systemd
  `EnvironmentFile` alone does not disable that lookup.
- Admin scheduler logs use `journalctl --user`, which cannot see a scheduler in
  the system journal.
- The deployment commit must be clean and backed up remotely before root-level
  installation or cutover.
- Provisioning requires an operator with interactive `sudo`; this account has
  no passwordless sudo.
- The historical `language-noti-pilot.timer` remains disabled.

These are release blockers and must be resolved before cutover.

## Target State

Use a non-login system account named `language-noti` and immutable releases:

```text
/opt/language-noti/releases/<git-sha>/       immutable application release
/opt/language-noti/current -> releases/...   atomic active-release symlink
/var/lib/language-noti/                      service home and persistent state
/etc/language-noti/scheduler.env             scheduler-only secrets and settings
/etc/systemd/system/language-noti-scheduler.service
/etc/systemd/system/language-noti-scheduler.timer
/run/language-noti/                          systemd-created lock directory
```

The service runs compiled JavaScript with system-installed Node.js 22. It does
not depend on a login session, `HOME`, NVM, npm scripts, `tsx`, or a release
directory `.env`. The shell runner remains a small coordinator for overlap
locking and planner/sender failure isolation.

Keep `Persistent=false`: downtime must not replay missed timer ticks or cause
burst delivery after startup.

## Fixed Design Decisions

1. Use a system account and system-level systemd timer. Cron is outside this plan.
2. Install Node.js 22 in a stable system path. Never use binaries in
   `/home/jude`.
3. Add a production build that emits runnable JavaScript under `dist/`, and
   invoke Node directly.
4. Let systemd load `/etc/language-noti/scheduler.env`. System mode must never
   fall back to a release `.env`.
5. Let systemd create `/run/language-noti` with `RuntimeDirectory`.
6. Retain the previous release, user units, repository, and environment until the
   rollback window closes.
7. Move scheduler health reporting to system-unit scope. Do not grant the admin
   process broad system-journal access to preserve the old log screen.

## Implementation Plan

### 1. Prepare and back up the implementation

- Work in an isolated branch and worktree while the live user timer continues.
- Never load the live `.env` or use the live Telegram token in tests.
- Run baseline tests, type-checking, and static audit before runtime changes.
- Commit atomically, push, and record the exact deployment Git SHA.
- Require a clean worktree and remotely available SHA before provisioning
  `/opt/language-noti`.

### 2. Produce a production runtime build

- Add a TypeScript configuration that emits ESM JavaScript to `dist/`, while
  retaining a separate no-emit type-check command.
- Provide compiled entry points for `plan-once` and `send-once`.
- Ensure imports run under Node.js 22 without `tsx` or another loader.
- Include Prisma generated client files, required engine binaries, corpus files,
  and all runtime assets in the release.
- Add a safe smoke test that invokes compiled entry points and resolves assets
  without production secrets.
- Prove the compiled runtime starts after development dependencies are pruned.

### 3. Make the runner dual-mode and explicit

Update `scripts/run-production-scheduler.sh` with two explicit modes:

- User mode loads the file named by `LANGUAGE_NOTI_ENV_FILE`, preserving the
  existing user service during transition.
- System mode accepts the environment loaded by systemd, requires mandatory
  variables, and never loads a release `.env`.

The runner must:

- use `SCHEDULER_NODE_BIN=/usr/bin/node` from the system unit;
- invoke `dist/jobs/plan-once.js` and `dist/jobs/send-once.js` directly;
- place the overlap lock at `$RUNTIME_DIRECTORY/scheduler.lock`;
- fail if Node, compiled entry points, runtime directory, or required environment
  variables are missing;
- preserve planner-first execution and one sender attempt after planner failure;
- return nonzero when either job fails;
- avoid NVM, npm, `HOME`, and `/tmp` in system mode.

Add focused tests for environment handling, lock placement, overlap, and every
planner/sender exit-code combination.

### 4. Build an immutable release

For the recorded SHA, stage a release without changing `current`:

1. Check out the exact SHA into `/opt/language-noti/releases/<git-sha>`.
2. Install from the lockfile with `npm ci` using system Node.js.
3. Run `prisma validate` and `prisma generate`.
4. Build the runtime and complete offline validation.
5. Test compiled jobs with production-like paths and a non-secret environment.
6. Prune development dependencies and repeat the compiled-runtime smoke test.
7. Make the release root-owned and read-only to `language-noti`.
8. Preserve the previous release and replace `current` atomically only after
   the staged release passes.

Run `prisma migrate deploy` as an explicit deployment step before cutover.
Never run schema migration from `ExecStart`. Record applied migrations and
confirm the prior release remains schema-compatible before continuing.

### 5. Provision the account, directories, and secrets

- Install Node.js 22 in the selected system path and verify its exact version.
- Create `language-noti` with home `/var/lib/language-noti` and a non-login
  shell.
- Create service, configuration, and release directories with least-privilege
  ownership and modes.
- Create `/etc/language-noti/scheduler.env` as `root:language-noti`, mode
  `640`.
- Copy only scheduler-required values: database URL, Telegram token, and safety
  settings. Exclude unrelated admin secrets.
- Verify as the service user that releases and secrets are readable but not
  writable.
- Perform provisioning from an operator session with interactive `sudo`.

### 6. Install the system units

Render and validate a service equivalent to:

```ini
[Unit]
Description=Language Noti production scheduler
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
User=language-noti
Group=language-noti
WorkingDirectory=/opt/language-noti/current
EnvironmentFile=/etc/language-noti/scheduler.env
Environment=LANGUAGE_NOTI_RUNTIME_MODE=system
Environment=SCHEDULER_NODE_BIN=/usr/bin/node
ExecStart=/opt/language-noti/current/scripts/run-production-scheduler.sh
RuntimeDirectory=language-noti
RuntimeDirectoryMode=0750
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=strict
UMask=0077
TimeoutStartSec=120
```

Render a timer equivalent to:

```ini
[Unit]
Description=Run Language Noti production scheduler every minute

[Timer]
OnBootSec=1min
OnUnitInactiveSec=1min
AccuracySec=5s
Persistent=false
Unit=language-noti-scheduler.service

[Install]
WantedBy=timers.target
```

Keep the new timer disabled during installation and offline validation. Run
`systemd-analyze security` after correctness checks. Add further hardening only
after proving it does not block Node or Prisma runtime paths.

### 7. Update monitoring and diagnostics

The existing admin reader uses `journalctl --user`, so it stops showing
scheduler logs after cutover. Update monitoring before switching timers:

- report whether the system timer is enabled and active;
- report the last service result, exit status, and activation time;
- clearly mark logs unavailable in admin unless a narrowly scoped, audited
  system-journal reader is implemented;
- keep full operator logs available through
  `sudo journalctl -u language-noti-scheduler.service`;
- update allowlists and docs so an empty user-journal result is never presented
  as a healthy scheduler;
- expose repeated failures through the existing alert path or a documented
  systemd failure check.

Do not add the admin account to `systemd-journal` or grant broad journal access
solely for this migration.

### 8. Complete offline validation

Run against the staged release:

```bash
bash -n scripts/run-production-scheduler.sh
npm run build
npm run build:runtime
npm test
npm run static:audit
npx prisma validate
systemd-analyze verify language-noti-scheduler.service language-noti-scheduler.timer
```

Also prove that:

- no Jude NVM path or runtime dependency on npm, `tsx`, `HOME`, or a release
  `.env` remains;
- compiled jobs work after development dependencies are removed;
- the service user can read but cannot modify releases or secrets;
- systemd supplies the environment and creates the lock directory;
- concurrent invocation cannot start a second planner or sender;
- planner failure permits one sender attempt and produces a failed unit;
- every rendered absolute path exists;
- monitoring reads system-unit state, not the old user unit.

### 9. Run the pre-cutover gate

Choose a maintenance window away from scheduled delivery. Before changing the
live user timer:

- confirm the release matches the reviewed, remotely backed-up SHA;
- confirm the worktree is clean and the previous release remains available;
- confirm the system timer is disabled and inactive;
- run `./scripts/check-sender-state.sh --env .env --fail-on-risk`;
- inspect due and near-due batches for every active user;
- stop if any batch is `sending`, failed, outside its delivery window, or needs
  operator review;
- record unit states, release target, migration state, and batch counts for
  rollback comparison.

### 10. Perform the single-owner cutover

Stop both the old timer and any already-running oneshot service:

```bash
systemctl --user disable --now language-noti-scheduler.timer
systemctl --user stop language-noti-scheduler.service
systemctl --user is-active language-noti-scheduler.timer
systemctl --user is-active language-noti-scheduler.service
```

Both old units must report inactive before continuing. An inactive check returns
a nonzero status; verify its literal output.

Load and test the system service once before enabling its timer:

```bash
sudo systemctl daemon-reload
sudo systemctl start language-noti-scheduler.service
sudo systemctl status language-noti-scheduler.service --no-pager
sudo journalctl -u language-noti-scheduler.service -n 100 --no-pager
```

A manual start can send due Telegram messages. Run it only after the database
gate. If the tick succeeds and diagnostics remain clean:

```bash
sudo systemctl enable --now language-noti-scheduler.timer
```

Never enable both scheduler timers, even briefly.

### 11. Verify production behavior

Observe at least three consecutive ticks and the first naturally due delivery:

```bash
sudo systemctl is-enabled language-noti-scheduler.timer
sudo systemctl is-active language-noti-scheduler.timer
sudo systemctl list-timers language-noti-scheduler.timer
sudo journalctl -u language-noti-scheduler.service -n 200 --no-pager
```

Verify in PostgreSQL and delivery records:

- each user is planned in their own IANA timezone;
- `scheduled_for` is correct UTC for Seoul and Mexico City;
- repeated ticks create no duplicate idempotency keys;
- a due batch is claimed, sent, and recorded exactly once;
- no stale lock, failed batch, window violation, or max-ping violation appears;
- admin health reports the system timer and latest service result;
- the old user timer remains disabled and inactive.

### 12. Verify logout and reboot separately

- Log out of Jude's session and confirm the system timer keeps ticking.
- Schedule reboot verification in a maintenance window with a rollback operator.
- After reboot, verify the timer, release symlink, and one successful tick.
- Confirm `loginctl show-user jude -p Linger` may remain `no`; continuity must
  no longer depend on Jude's user manager.

## Rollback

Rollback changes the active runner and release. It never edits or deletes batches.
First prevent concurrent execution:

```bash
sudo systemctl disable --now language-noti-scheduler.timer
sudo systemctl stop language-noti-scheduler.service
sudo systemctl is-active language-noti-scheduler.timer
sudo systemctl is-active language-noti-scheduler.service
```

Require both system units to be inactive. Then:

1. Run sender-state diagnostics and inspect batches touched by the failed tick.
2. If the release failed, atomically repoint `current` to the previous
   schema-compatible release. Reverse a database migration only through a
   separately reviewed rollback.
3. Confirm the old repository, environment, and units match pre-cutover state.
4. Re-enable the user timer only after the system service stops:

   ```bash
   systemctl --user enable --now language-noti-scheduler.timer
   ```

5. Observe one user-timer tick and rerun sender-state diagnostics.

Use both journals during diagnosis:

```bash
journalctl --user -u language-noti-scheduler.service -n 100 --no-pager
sudo journalctl -u language-noti-scheduler.service -n 100 --no-pager
```

Idempotency makes rollback safe only after the new service is fully stopped and
every in-flight send is resolved.

## Acceptance Criteria

- Implementation is committed, pushed, and deployed from a recorded clean SHA.
- System Node.js 22 runs compiled JavaScript without NVM, npm scripts, `tsx`, or
  a release `.env`.
- The `language-noti` account cannot modify releases or secrets.
- The system timer survives logout and reboot without user linger.
- The old user timer and service are disabled and inactive.
- At least three ticks and one naturally due delivery are verified.
- Repeated ticks create no duplicate batches or send outcomes.
- Seoul and Mexico City local dates remain correct with correct UTC storage.
- Sender diagnostics remain clean.
- Admin health uses system-unit state and cannot show stale user-journal output as
  scheduler health.
- The prior compatible release and user-timer rollback remain available through
  the observation window.

## Scope Boundary

This migration covers the planner and sender scheduler plus monitoring changes
needed to represent its system-unit state. Telegram polling and the admin web
process remain user services. Migrating them needs separate release, privilege,
port, and rollback plans.
