# Telegram SRS Bot

Status: current — M0-M5, M7-M13, and multilingual D-01-D-08 are complete; the 2026-08-27 through 2026-09-02 one-user pilot is closed revise, and M6 product acceptance remains incomplete.

Telegram 알림으로 단어를 노출하고, 사용자가 원할 때만 짧은 Review를 진행하는 PostgreSQL 기반 SRS 봇이다.

```text
단어 등록 -> Exposure 계획 -> Telegram 발송 -> 선택적 Review
         -> 기록 -> Carryover/Backlog -> 다음 계획
```

## Current Position

Last verified: 2026-10-01 KST against the live PostgreSQL data, systemd user units, network listeners, linger state, and Git state. The latest full automated run passed 360 tests.

| Track | Status |
| --- | --- |
| Product implementation | M0-M5 and technical slices M7-M13 implemented |
| Release milestone | M6 runtime continuity passed; product acceptance remains incomplete |
| MVP functional gates | Gates A-G passed |
| Automated verification | latest scheduler activation validation passed build, static audit, and 360/360 tests |
| Database | PostgreSQL 16.14 on loopback, 11 migrations applied, 2 active users |
| Multilingual foundation | D-01-D-08 implemented; synthetic de-ko canary passed |
| Corpus | 24 lexemes/30 senses imported as immutable `shadow`; user display blocked |
| Runtime evidence | clean same-commit plan/send/exposure/callback pack; all required audits pass |
| Release decision | historical pilot closed revise; current operation is limited to explicitly allowlisted users |
| Recurring scheduler | production user timer enabled/active; runs planner then sender every minute for each user local timezone |
| Pilot execution | 7/7 dates, 26/26 batches, 84 exposures, 66 opens, 12 Review answers, zero safety violations |
| Operator control | bot, admin, and production scheduler user units enabled/active; pilot timer disabled; `Linger=no` still blocks guaranteed logout/reboot continuity |

The 2026-07-23 and 2026-08-19 through 2026-08-25 runs remain historical incomplete evidence and are not combined with the completed boundary. The final run proved seven-day technical continuity with an overlap-safe, fail-closed coordinator. Final feedback reported an acceptable experience and pressure 1/5, preferred three pings/day, and identified two Telegram UX defects: the read-only card disappeared, and Review left source meanings visible. Review started for 4/26 batches (15.4%); the two UX fixes plus fail-closed Review card replacement are now code-complete and automated-verified (2026-09-28: build clean, 186/186 tests), but still need user-visible acceptance on a real client, and the success threshold remains unresolved, so the post-pilot decision stays revise. See [Pilot Run Closure — 2026-08-27](./docs/pilot-run-closure-2026-08-27.md) and [M6 Remaining Work — Detailed Context (2026-09-28)](./docs/m6-remaining-work-context-2026-09-28.md).

## Source of Truth

| Question | Document |
| --- | --- |
| What is the product acceptance status? | [MVP Readiness Snapshot](./docs/mvp-readiness-snapshot.md) |
| What does each milestone mean? | [MVP Milestones](./Projects/Telegram%20SRS%20Bot/MVP%20Milestones.md) |
| What must pass? | [Verification Gates](./Projects/Telegram%20SRS%20Bot/Verification%20Gates.md) |
| What command should run next? | [Next Runtime Steps](./NEXT-RUNTIME-STEPS.md) |
| How are documents organized? | [Documentation Index](./docs/README.md) |
| What runtime is canonical? | [Linux Runtime Standard](./docs/linux-runtime-standard.md) |
| How does the current system work? | [System Flow and Architecture](./docs/system-flow-and-architecture.md) |
| What is the current live architecture decision? | [Architecture Review - 2026-10-01](./docs/architecture-review-2026-10-01.md) |
| What defines “day” across timezones? | [User-Local Planning and Timezone Policy](./docs/timezone-planning-policy.md) |
| What changed in the multilingual rollout? | [Multilingual Rollout Record](./docs/multilingual-rollout-2026-07-20.md) |
| What is the planned SRS scheduling change? | [SRS Scheduling Plan - 2026-11-04](./docs/srs-scheduling-plan-2026-11-04.md) |

M14-M86 labels found in implementation logs are historical work-item IDs, not additional product milestones. They must not be used to report product completion.

## Runtime Standard

- Linux, validated on Ubuntu 24.04 LTS
- Bash 5+
- Node.js 22+ and npm 10+
- PostgreSQL 16 reachable through `DATABASE_URL`
- PostgreSQL 16 client tools on `PATH`
- `jq` 1.6+ and Git
- Telegram sandbox bot token

Docker is optional. The application, Prisma, and evidence tools only require a reachable PostgreSQL database and host `psql`.

## Quick Start

```bash
cp .env.example .env
chmod 600 .env
${EDITOR:-vi} .env

source ./scripts/load-env.sh .env
source "$HOME/.nvm/nvm.sh"  # only when Node is managed by NVM

npm ci
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate:deploy
npm run preflight
npm run build
npm test
```

Run repository and environment diagnostics:

```bash
./scripts/static-contract-audit.sh
./scripts/runtime-evidence-precheck.sh
```

Keep Telegram command handling and automatic user-local exposure delivery active with separate systemd user units:

```bash
npm run bot:service:install
npm run scheduler:service:install
systemctl --user is-active language-noti-bot.service
systemctl --user is-active language-noti-scheduler.timer
```

The polling service and production scheduler have separate failure and restart boundaries. See [Telegram Bot Polling Service](./docs/bot-polling-service.md) and [Production Exposure Scheduler](./docs/production-scheduler.md).

## Implemented Surface

- Commands: `/start`, `/help`, `/add`, `/remove`, `/list`, `/today`, `/settings`, `/language`, `/pause`, `/resume`
- Compatibility alias: `/archive`
- Persisted user, settings, vocabulary, exposure, daily state, and Review data
- Idempotent daily planning and atomic due-batch claiming
- Manual `plan:once`, `send:once`, and `exposure:once` execution
- Recurring one-minute production coordinator for user-local planning and due-batch delivery
- Exposure read/Review CTA callbacks and persisted Review sessions
- Carryover, backlog, and weak-answer priority
- Multiple stored learning profiles with one active profile, next-local-date language switching, and opt-in English fallback
- Pre-reveal recall Review with persisted reveal/advance phases and idempotent callbacks
- Linux/Bash diagnostics, evidence capture, sender checks, and audit profiles

There is no standalone `/review` command in v0.1. Review begins from an Exposure message CTA.

## Corpus R&D

앱 기능과 분리된 다국어 코퍼스 파일럿 수집 경로가 있다. 독일어는 필수 언어이며, 현재 파일럿은 영어·독일어·스웨덴어를 같은 레코드 모델로 정규화한다.

```bash
npm run corpus:fetch
npm run corpus:build
npm run corpus:audit
npm run corpus:standards:audit
npm run corpus:seed:de-ko:audit
npm run corpus:shadow:de-ko
```

대용량 원본과 일반 파생 데이터는 Git에 커밋하지 않는다. 독일어-한국어 canary seed는 checksum·라이선스·검수 차단 상태를 함께 고정한 예외적인 소형 release다. 기존 수집 재현은 [Corpus Pilot](./docs/corpus-pilot.md), 새 데이터셋 표준은 [Corpus Dataset Standard](./docs/corpus-dataset-standard.md), shadow 운영은 [German-Korean Shadow Runbook](./docs/de-ko-corpus-shadow-runbook.md)을 따른다.

사용자용 `/language` 명령은 기본적으로 꺼져 있다. migration과 검증이 완료된 runtime에서만 다음 플래그를 명시한다. 이 플래그는 UI 노출 범위이며, 전체 코드 rollback은 additive schema 위에서 검증된 이전 app release로 수행한다.

```bash
export MULTILINGUAL_PROFILES_ENABLED=true
```

## Access Control

The effective allowlist is the **union of two sources**:

1. `ALLOWED_TELEGRAM_USER_IDS` (environment) — a comma-separated list of numeric Telegram user IDs (for example `111111111,222222222`). Whitespace is trimmed and empty entries dropped; a non-numeric entry makes environment loading fail. These act as a **break-glass bootstrap**: always allowed, never stored in the database, and not removable from the admin page.
2. The `allowed_telegram_users` table — managed at runtime from the [admin page](./docs/admin-page.md). The bot refreshes it behind a 5-second cache, so changes apply without a restart.

Behavior:

- When **both sources are empty, the bot accepts any Telegram user** and logs a single boot warning naming `ALLOWED_TELEGRAM_USER_IDS`.
- When either is populated, commands and callback queries from unlisted accounts are refused before any handler, repository, or Review/exposure service runs (no database writes).
- If the database read fails, the last known good snapshot is kept. If no snapshot was ever obtained, the bot treats the state as restricted rather than falling open, and recovery is through the environment break-glass list.
- **Set `ALLOWED_TELEGRAM_USER_IDS` to your own numeric Telegram user ID before any non-sandbox use** so the bot cannot be driven by arbitrary accounts.

```bash
ALLOWED_TELEGRAM_USER_IDS="111111111"
```

## Admin Page

An admin page manages the allowlist and shows service health. It runs as a separate process and installs no planner or sender. It binds to loopback by default; the current LAN deployment requires the protected proxy/firewall boundary documented in the admin runbook.

```bash
export ADMIN_TOKEN="$(openssl rand -base64 36)"   # 32+ characters required
npm run admin:serve                                # http://127.0.0.1:8787
```

It refuses to start without a 32+ character `ADMIN_TOKEN`, binds to `127.0.0.1` by default, and protects mutations with CSRF tokens. Do not expose it on a public interface without additional protection. See [Admin 페이지](./docs/admin-page.md).

## Safety Boundary

- Never commit `.env` or `evidence/`.
- Set `ALLOWED_TELEGRAM_USER_IDS` before any non-sandbox use; an unset value accepts any Telegram user.
- Use a clean commit for passing evidence.
- Stop before sending if preflight, migration, build, tests, or sender-state checks fail.
- Stop after any `sent_unrecorded` or `failed_unrecorded` result.
- Verify every active user IANA timezone, local delivery window, and sender state before policy changes.
- Treat `/pause` and `/resume` as persistent user opt-out/opt-in controls, not a daily operator ritual; pause on user request or a stop condition.
- Do not reactivate the completed pilot timer; production recurring scheduling belongs only to `language-noti-scheduler.timer`.

## Stack

Node.js 22+, TypeScript, grammY, PostgreSQL 16, Prisma, Vitest, and tsx.
