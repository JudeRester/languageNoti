# Telegram SRS Bot

Status: M0-M5, M7-M13, and multilingual D-01-D-08 are complete; the second one-user run closed incomplete after one represented date, and M6 remains incomplete.

Telegram 알림으로 단어를 노출하고, 사용자가 원할 때만 짧은 Review를 진행하는 PostgreSQL 기반 SRS 봇이다.

```text
단어 등록 -> Exposure 계획 -> Telegram 발송 -> 선택적 Review
         -> 기록 -> Carryover/Backlog -> 다음 계획
```

## Current Position

Last verified: 2026-08-26 against the live PostgreSQL schema, Telegram bot identity, restart-run reconciliation, and active polling service

| Track | Status |
| --- | --- |
| Product implementation | M0-M5 and technical slices M7-M13 implemented |
| Release milestone | M6 Pilot Readiness in progress |
| MVP functional gates | Gates A-G passed |
| Automated verification | 2026-08-26 build passed; 176/176 tests passed; static audit 0 failures/0 warnings; systemd unit verified |
| Database | PostgreSQL 16.14, six migrations applied, preflight `ok: true` |
| Multilingual foundation | D-01-D-08 implemented; synthetic de-ko canary passed |
| Corpus | 24 lexemes/30 senses imported as immutable `shadow`; user display blocked |
| Runtime evidence | clean same-commit plan/send/exposure/callback pack; all required audits pass |
| Release decision | restart run result: revise; former manual M20 GO suspended for another run |
| Recurring scheduler | disabled; M33 decision pending |
| Pilot execution | 2026-08-19–25 boundary closed incomplete: one successful represented date; six dates have no evidence |
| Operator control | user active; polling user service enabled/active with zero restarts; no planner/sender timer |

The first scoped run started on 2026-07-23 KST and stopped after one date. A separately bounded 2026-08-19 through 2026-08-25 run delivered one six-item batch on Day 1, but 2026-08-20 through 2026-08-25 have no evidence and cannot be represented retroactively. That run is closed as `incomplete/revise`. No new exposure run is authorized until polling lifetime and daily-operation coverage are durable; recurring planning and sending still require M33.

## Source of Truth

| Question | Document |
| --- | --- |
| What is the current status? | [MVP Readiness Snapshot](./docs/m38-mvp-readiness-snapshot.md) |
| What does each milestone mean? | [MVP Milestones](./Projects/Telegram%20SRS%20Bot/MVP%20Milestones.md) |
| What must pass? | [Verification Gates](./Projects/Telegram%20SRS%20Bot/Verification%20Gates.md) |
| What command should run next? | [Next Runtime Steps](./NEXT-RUNTIME-STEPS.md) |
| How are documents organized? | [Documentation Index](./docs/README.md) |
| What runtime is canonical? | [Linux Runtime Standard](./docs/linux-runtime-standard.md) |
| How does the current system work? | [System Flow and Architecture](./docs/system-flow-and-architecture.md) |
| What defines “day” across timezones? | [User-Local Planning and Timezone Policy](./docs/timezone-planning-policy.md) |
| What changed in the multilingual rollout? | [Multilingual Rollout Record](./docs/multilingual-rollout-2026-07-20.md) |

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

Keep Telegram command and callback polling active with the systemd user service:

```bash
npm run bot:service:install
systemctl --user is-active language-noti-bot.service
```

This installs no planner, sender, or timer. See [Telegram Bot Polling Service](./docs/bot-polling-service.md) for operation and the optional linger boundary.

## Implemented Surface

- Commands: `/start`, `/help`, `/add`, `/remove`, `/list`, `/today`, `/settings`, `/language`, `/pause`, `/resume`
- Compatibility alias: `/archive`
- Persisted user, settings, vocabulary, exposure, daily state, and Review data
- Idempotent daily planning and atomic due-batch claiming
- Manual `plan:once`, `send:once`, and `exposure:once` execution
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

## Safety Boundary

- Never commit `.env` or `evidence/`.
- Use a clean commit for passing evidence.
- Stop before sending if preflight, migration, build, tests, or sender-state checks fail.
- Stop after any `sent_unrecorded` or `failed_unrecorded` result.
- Operate only within the accepted M20 scope: one `Asia/Seoul` user, explicit local-time planning/sending, and daily evidence.
- Treat `/pause` and `/resume` as persistent user opt-out/opt-in controls, not a daily operator ritual; pause on user request or a stop condition.
- Keep recurring scheduling disabled until M33 is accepted.

## Stack

Node.js 22+, TypeScript, grammY, PostgreSQL 16, Prisma, Vitest, and tsx.
