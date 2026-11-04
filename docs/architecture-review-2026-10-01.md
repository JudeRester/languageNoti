# Architecture Review - 2026-10-01

Status: current architecture decision
Review scope: live host runtime, process boundaries, PostgreSQL, Telegram,
scheduler, admin surface, deployment, recovery, and documentation

> Scope note: this document keeps the live runtime stable for the linger and
> service-operations decision. It does not settle the long-term application
> stack or approve a DB transfer, Prisma removal, Python rewrite, or separate
> Mk.2. The later discussion and open evaluation boundary are recorded in
> [아키텍처 및 학습 스택 재평가 담론](./architecture-and-learning-stack-reassessment-2026-10-01.ko.md).

## Decision

Keep the existing Node.js, TypeScript, tsx, npm, Prisma, and PostgreSQL stack
for the current live-runtime and linger change. For the current two-user
deployment, continue with systemd user services and
enable linger for Jude.

Do not introduce any of the following as part of the linger change:

- a Python rewrite;
- replacement or removal of Prisma;
- a mandatory `dist/` build;
- `npm prune --omit=dev`;
- a dedicated Linux service account.

Those are independent architecture choices. None is required to keep the current
application alive after logout or reboot.

The dedicated service-account migration is deferred. If reconsidered, it must
preserve the existing application stack first and justify any additional build or
dependency changes separately.

## Evidence Snapshot

Observed directly on the live host on 2026-10-01:

| Area | Observed state |
| --- | --- |
| Host runtime | Ubuntu/Linux, Bash, Node.js 22.23.1 through Jude's NVM |
| Bot | user service enabled and active |
| Admin | user service enabled and active |
| Scheduler | user timer enabled and active; one-minute interval |
| Historical pilot | separate legacy timer; must remain disabled |
| Linger | `Linger=no` at review time |
| PostgreSQL | 16.14, listening only on loopback port 5432 |
| Database data | 2 users, 2 active users, 2 DB allowlist entries |
| Migrations | 11 applied migrations |
| Admin listener | `0.0.0.0:8787` |
| Admin app allowlist | LAN `192.168.0.0/24` plus loopback |
| Application mode | `APP_ENV=development` |
| Source recovery | local `master` is five commits ahead of `origin/master` |
| Secrets | one shared repository `.env`, mode `600 jude:jude` |
| Deployment | live mutable working tree and `node_modules` under Jude's home |

The repository contains an nginx TLS reverse-proxy configuration for another
host. This review verified the application listener on the app host, but did not
verify the remote nginx host or its firewall. The direct port therefore remains a
separate exposure path until host firewall and proxy deployment are verified.

## Current Runtime Architecture

```mermaid
flowchart LR
    U[Telegram users] <--> TG[Telegram Bot API]

    subgraph UserManager["Jude systemd user manager"]
        BOT[bot.service<br/>long polling]
        ADMIN[admin.service<br/>HTTP admin]
        TIMER[scheduler.timer<br/>every minute]
        JOB[scheduler.service<br/>oneshot]
    end

    subgraph NodeApp["Node.js / TypeScript / tsx"]
        CMD[commands and callbacks]
        PLAN[daily planner]
        SEND[due-batch sender]
        ADM[admin server and monitoring]
        PRISMA[Prisma Client and repositories]
    end

    DB[(PostgreSQL 16<br/>loopback)]
    BROWSER[LAN browser]
    PROXY[nginx TLS proxy<br/>repository config]

    TG <--> BOT
    BOT --> CMD
    TIMER --> JOB
    JOB --> PLAN
    JOB --> SEND
    ADMIN --> ADM

    CMD --> PRISMA
    PLAN --> PRISMA
    SEND --> PRISMA
    ADM --> PRISMA
    PRISMA <--> DB
    SEND --> TG

    BROWSER -. HTTPS if deployed .-> PROXY
    PROXY -. HTTP to app host .-> ADMIN
    BROWSER -. direct HTTP currently reachable on LAN .-> ADMIN
```

There is no in-process cron loop. Telegram polling, admin HTTP, and recurring
planning/sending have separate process and restart boundaries.

The scheduler runner executes the planner first and attempts the sender even when
planning fails. The planner and sender start separate Node.js processes and
separate Prisma clients on every tick.

## Layer Review

### Domain and application logic

The core design is sound:

- user-local dates use stored IANA timezones;
- planned instants are stored in UTC;
- policy snapshots preserve the interpretation of historical batches;
- planning uses database uniqueness to prevent duplicate batches;
- sending uses an atomic database claim rather than trusting the timer;
- sender guards recheck user state, local date, window, profile revision, and
  daily ping limits;
- Review and exposure state live in PostgreSQL rather than process memory;
- narrow repository interfaces allow most policy tests to run without a real DB.

The strongest boundary is the combination of database constraints and sender
state transitions. Duplicate timer ticks do not by themselves create duplicate
delivery.

One known exception remains: `DailyExposurePlannerRunner` reads some planning
data through `PrismaClient` directly while writes use a repository port. This is
an acceptable practical compromise at the current size.

### Process composition

The process entrypoints are separated, but dependency composition is wider than
necessary.

`createApp()` constructs the bot, planner, sender, review services, and every
repository for every caller. Consequences:

- `plan-once` requires `TELEGRAM_BOT_TOKEN` even though planning sends nothing;
- the polling bot constructs planner and sender objects that it never invokes;
- admin calls the general application environment loader and receives the
  Telegram token largely so it can redact logs;
- every process reads the same `.env` and therefore receives secrets it does
  not need.

This is technical debt, not a reason to replace Prisma or Node.js. A future
refactor should introduce narrow composition roots:

```text
createBotRuntime()
createPlannerRuntime()
createSenderRuntime()
createAdminRuntime()
```

Each runtime should receive only its required configuration and secrets.

### Scheduler

The external systemd timer is appropriate for this deployment:

- the bot remains responsive independently of planner failures;
- a failed oneshot is visible in the user journal;
- `flock` prevents direct-script overlap;
- database locking provides a second concurrency boundary;
- `Persistent=false` avoids replay bursts after downtime.

Running the planner every minute is simple and safe for two users. It may become
wasteful with a much larger user count, but changing frequency or introducing a
queue is not justified now.

A successful `Type=oneshot` service is normally inactive between ticks.
Monitoring must evaluate the timer state plus the last service `Result`,
`ExecMainStatus`, and completion timestamp.

### PostgreSQL and Prisma

Prisma remains an appropriate stack:

- Prisma migrations are the schema history;
- `@prisma/client` is the application's typed runtime data layer;
- the Prisma CLI is the deployment tool for validation, generation, and
  migrations.

The live PostgreSQL listener is restricted to loopback, which is a strong host
network boundary.

The application role currently also owns the database and applies migrations.
That keeps a small deployment simple, but gives long-running application
processes more schema privilege than they need. A separate migration role and
runtime role can be considered later. It is not required for linger.

No current recurring backup schedule and restore verification runbook was found.
Historical one-off backups exist, but they do not protect current live data.

### Telegram access control

The effective allowlist is the union of environment IDs and DB rows. The live DB
currently has two allowlist entries.

The design deliberately becomes open when both sources are empty. This makes
initial setup easy but is risky for a production bot: accidental deletion of all
DB allowlist rows while the environment list is empty changes the bot from
restricted to open.

Recommended production behavior is one of:

- configure at least one environment break-glass Telegram ID; or
- make `APP_ENV=production` refuse startup when the effective allowlist is
  empty.

The first option is operationally simpler and provides recovery during DB
failure.

### Admin network boundary

This is the most immediate security concern found in the review.

The application currently listens on every IPv4 interface at port 8787 and
allows the entire local `192.168.0.0/24` network. Direct clients can therefore
reach the plain HTTP application without passing through the repository's nginx
TLS and rate-limit configuration.

Even with a strong admin password or token, direct HTTP permits credentials and
session cookies to travel unencrypted on the LAN.

Choose and verify one boundary:

1. Bind the admin app to loopback and use an SSH tunnel.
2. Keep the remote nginx topology, restrict `ADMIN_ALLOWED_CIDRS` to the nginx
   host plus loopback, and firewall port 8787 so only nginx can reach it.

The second option matches the committed nginx design. The remote nginx
configuration and firewall still require host-level verification.

### Deployment and runtime ownership

The current deployment is a mutable Git working tree:

- units point directly to the repository;
- processes load Jude's NVM;
- dependencies live in repository `node_modules`;
- code changes take effect on the next process restart;
- a failed checkout, dependency change, or home-directory change can break all
  services at the next boot.

Linger does not worsen this model, but it makes reboot startup depend on it.

For the current personal deployment this is acceptable after the exact live
commit is pushed and a recovery procedure is documented. Immutable releases can
be added later without changing language, ORM, or package layout.

### Observability

Existing strengths:

- bot, admin, and scheduler have separate journals;
- sender failures return nonzero;
- admin shows DB connectivity, migrations, batch counts, and sender-risk data;
- scheduler logs are accessible because all processes remain in the same user
  journal.

Remaining gaps:

- admin monitoring reports bot state but does not provide scheduler timer state
  and last oneshot result as first-class health;
- there is no automatic alert for repeated scheduler failures;
- `APP_ENV=development` makes production logs and sender lock ownership
  misleading;
- several canonical documents still describe the old one-user pilot and claim no
  production scheduler is installed.

### Recovery

Current recovery has three independent assets:

1. Git source and lockfile;
2. the protected runtime `.env`;
3. PostgreSQL data.

At review time, five live scheduler-related commits existed only on local
`master`. A host loss would therefore make the source harder to reconstruct.

No recurring current-data backup schedule was found. A complete recovery design
needs:

- remote backup of the exact deployed Git SHA;
- protected backup of `.env` or separately recorded secret recovery;
- scheduled PostgreSQL custom-format dumps;
- checksums and retention;
- a restore rehearsal into an isolated PostgreSQL instance;
- a record of the Node.js version and enabled user units.

## Findings and Priority

| Priority | Finding | Required response |
| --- | --- | --- |
| P1 | `Linger=no` leaves logout/reboot continuity unproven | Enable linger and complete logout plus reboot verification |
| P1 | Admin port 8787 has a direct LAN HTTP path | Restrict to SSH tunnel or nginx host plus firewall |
| P1 | Five deployed commits are not on the remote | Push the exact live commit before treating reboot recovery as complete |
| P1 | No recurring current PostgreSQL backup/restore procedure was found | Add scheduled dumps, retention, checksum, and restore rehearsal |
| P1 | Canonical docs contradict the live scheduler and multi-user state | Use this review as the current runtime snapshot and update stale summaries |
| P2 | `APP_ENV=development` on the live host | Set production mode during a controlled restart and verify all units |
| P2 | Shared `.env` gives every process unnecessary secrets | Split config after the linger change |
| P2 | `createApp()` assembles unrelated capabilities | Add narrow bot/planner/sender/admin composition roots |
| P2 | Empty environment plus DB allowlist opens access | Configure a break-glass ID or fail closed in production |
| P2 | Mutable working tree, NVM, and `node_modules` form the deployment | Document and later isolate releases if operational need justifies it |
| P3 | Migration and runtime use the same DB owner role | Consider separate roles after backup and recovery are established |
| P3 | Planner runs every minute for every active user | Revisit only if user count or DB load grows materially |

## Recommended Change Order

### Phase 0: continuity and recovery

1. Enable linger using
   [systemd User Service Linger Operations Guide](./user-service-linger-runbook.md).
2. Verify logout behavior and then reboot behavior in a safe window.
3. Push the exact live commit to the remote.
4. Establish a current PostgreSQL backup and isolated restore check.
5. Correct `APP_ENV` during a controlled restart.
6. Close the direct admin HTTP path or deliberately adopt the SSH-tunnel model.
7. Keep the historical pilot timer disabled.

### Phase 1: least privilege inside the existing stack

1. Split environment schemas by process.
2. Add narrow composition roots.
3. Add scheduler timer and last-result status to admin monitoring.
4. Require a nonempty effective allowlist in production or configure an
   environment break-glass ID.
5. Add a daily operational check or alert for repeated scheduler failures.

### Phase 2: deployment isolation if needed

If the deployment grows beyond a personal two-user service:

1. stage immutable release directories;
2. pin a Node.js runtime outside Jude's mutable NVM;
3. separate database migration and runtime roles;
4. reconsider a dedicated Linux service account.

This phase still does not require a Python rewrite, Prisma removal, compilation
to `dist/`, or dependency pruning. Each should be evaluated independently
against a concrete operational problem.

## Acceptance Boundary for the Interim Architecture

The user-service plus linger design is accepted for the current small deployment
when all of the following hold:

- `Linger=yes`;
- bot, admin, and scheduler timer start after reboot without an interactive login;
- the pilot timer remains disabled;
- scheduler last results remain successful across at least three ticks;
- sender diagnostics are clean;
- the exact source commit exists remotely;
- current PostgreSQL data has a verified recoverable backup;
- the admin port is reachable only through the chosen protected path;
- production access cannot become open silently;
- the live runtime snapshot is documented accurately.

Until those conditions are met, the application may continue running, but
unattended operation and disaster recovery remain only partially established.
