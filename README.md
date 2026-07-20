# Telegram SRS Bot

Status: M0-M5 and M7-M13 implementation complete; M6 Pilot Readiness is in progress and remains no-go.

Telegram 알림으로 단어를 노출하고, 사용자가 원할 때만 짧은 Review를 진행하는 PostgreSQL 기반 SRS 봇이다.

```text
단어 등록 -> Exposure 계획 -> Telegram 발송 -> 선택적 Review
         -> 기록 -> Carryover/Backlog -> 다음 계획
```

## Current Position

Last verified: 2026-07-17, commit `22f7db9`

| Track | Status |
| --- | --- |
| Product implementation | M0-M5 and technical slices M7-M13 implemented |
| Release milestone | M6 Pilot Readiness in progress |
| MVP functional gates | Gates A-G passed |
| Automated verification | build passed; 151/151 tests passed |
| Database | PostgreSQL 16.14, two migrations applied, preflight `ok: true` |
| Runtime evidence | clean-commit `runtime-base` audit passed locally |
| Release decision | M42 Red; M20 explicit no-go on three manifest provenance failures |
| Recurring scheduler | disabled; M33 decision pending |
| Operator control | user paused; polling stopped; timed stop drill passed in about 29 seconds |

The functional loop, M21 database evidence, consent, and operator stop control are proven, but the project is not ready for a 1-user pilot. A new clean pack must provide manifest-backed plan/send/exposure/callback proof from one intended commit, bot, user, and database before M42/M20 can be reconsidered.

## Source of Truth

| Question | Document |
| --- | --- |
| What is the current status? | [MVP Readiness Snapshot](./docs/m38-mvp-readiness-snapshot.md) |
| What does each milestone mean? | [MVP Milestones](./Projects/Telegram%20SRS%20Bot/MVP%20Milestones.md) |
| What must pass? | [Verification Gates](./Projects/Telegram%20SRS%20Bot/Verification%20Gates.md) |
| What command should run next? | [Next Runtime Steps](./NEXT-RUNTIME-STEPS.md) |
| How are documents organized? | [Documentation Index](./docs/README.md) |
| What runtime is canonical? | [Linux Runtime Standard](./docs/linux-runtime-standard.md) |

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

## Implemented Surface

- Commands: `/start`, `/help`, `/add`, `/remove`, `/list`, `/today`, `/settings`, `/pause`, `/resume`
- Compatibility alias: `/archive`
- Persisted user, settings, vocabulary, exposure, daily state, and Review data
- Idempotent daily planning and atomic due-batch claiming
- Manual `plan:once`, `send:once`, and `exposure:once` execution
- Exposure read/Review CTA callbacks and persisted Review sessions
- Carryover, backlog, and weak-answer priority
- Linux/Bash diagnostics, evidence capture, sender checks, and audit profiles

There is no standalone `/review` command in v0.1. Review begins from an Exposure message CTA.

## Corpus R&D

앱 기능과 분리된 다국어 코퍼스 파일럿 수집 경로가 있다. 독일어는 필수 언어이며, 현재 파일럿은 영어·독일어·스웨덴어를 같은 레코드 모델로 정규화한다.

```bash
npm run corpus:fetch
npm run corpus:build
npm run corpus:audit
npm run corpus:standards:audit
```

원본과 파생 데이터는 Git에 커밋하지 않는다. 기존 수집 재현은 [Corpus Pilot](./docs/corpus-pilot.md), 새 데이터셋의 레코드·출처·릴리스 모델과 승인 조건은 [Corpus Dataset Standard](./docs/corpus-dataset-standard.md)를 따른다.

## Safety Boundary

- Never commit `.env` or `evidence/`.
- Use a clean commit for passing evidence.
- Stop before sending if preflight, migration, build, tests, or sender-state checks fail.
- Stop after any `sent_unrecorded` or `failed_unrecorded` result.
- Do not start the pilot before M20 is explicitly go.
- Keep recurring scheduling disabled until M33 is accepted.

## Stack

Node.js 22+, TypeScript, grammY, PostgreSQL 16, Prisma, Vitest, and tsx.
