# System Flow and Architecture

Status: current flow; runtime snapshot refreshed 2026-10-01

Last verified: 2026-10-01 KST. See [Architecture Review - 2026-10-01](./architecture-review-2026-10-01.md) for findings and priorities.

이 문서는 현재 구현된 Telegram 학습 흐름, 런타임 구성, PostgreSQL 데이터 경계를 한눈에 설명한다. 코드 모듈 구조와 확장 지점은 [제품 아키텍처 (코드 구조)](./architecture.md), 스택 선택 근거는 [Technical Architecture](../Projects/Telegram%20SRS%20Bot/Technical%20Architecture.md)를 본다. 제품 준비 상태는 [MVP Readiness Snapshot](./mvp-readiness-snapshot.md), 실제 운영 명령은 [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md)이 우선한다.

## Current Runtime Snapshot

| Item | Current state |
| --- | --- |
| Runtime | Ubuntu/Linux, Bash, Node.js 22.23.1 through Jude's NVM; systemd user manager |
| Application | bot and admin user services enabled/active; production scheduler user timer enabled/active |
| Database | host PostgreSQL 16.14 on loopback; 11 migrations applied; 2 active users |
| Scheduling | production planner/sender timer runs every minute; pilot coordinator remains disabled/inactive |
| Session boundary | `Linger=no` at review time; enable and verify linger for unattended logout/reboot operation |
| Network boundary | PostgreSQL loopback-only; admin listens on `0.0.0.0:8787` with LAN allowlist and requires proxy/firewall review |
| Source recovery | local master is five commits ahead of origin/master |
| Product acceptance | historical pilot closed `revise`; current operation is limited to explicitly allowlisted users |
| Access control | 2 DB allowlist entries; no environment break-glass ID configured at review time |
| German corpus | immutable `shadow` release; no automatic vocabulary registration |

The snapshot is diagnostic evidence, not a permanent configuration contract. Recheck the live database before operating.

## User Learning Flow

```mermaid
flowchart TD
    U[Telegram user] --> C{User action}

    C -->|/start, /settings, /language| CFG[Create or update user settings]
    C -->|/add term - meaning| ADD[Create a manual custom sense<br/>under the active profile]
    C -->|/pause or /resume| STATE[Change notification status]

    CFG --> DB[(PostgreSQL)]
    ADD --> DB
    STATE --> DB

    OP[Linux/Bash operator] -->|npm run plan:once| PLAN[Daily planner]
    DB --> PLAN
    PLAN -->|activate a due language profile| PROFILE[One active learning profile]
    PROFILE --> PLAN
    PLAN -->|select active words and weak signals| BATCH[Scheduled exposure batches<br/>with policy and language snapshots]
    BATCH --> DB

    OP -->|npm run send:once| SEND[Sender drains due batches<br/>up to the per-run cap]
    DB --> SEND
    SEND --> GUARD{User active, correct local date,<br/>inside window, ping limit,<br/>same profile revision?}
    GUARD -->|no| SKIP[No send or stale batch skipped]
    GUARD -->|yes| TG[Telegram Bot API]
    TG --> MSG[Exposure message]
    MSG -->|Read only| READ[Record read interaction]
    MSG -->|Quick review| REVIEW[Recall prompt]
    REVIEW --> ANSWER[Known / Unsure / Unknown]
    ANSWER --> REVEAL[Reveal snapshotted meaning]
    REVEAL --> NEXT[Next item or summary]
    READ --> DB
    ANSWER --> DB
    REVEAL --> DB
    NEXT --> DB
    DB -->|next planning run| PLAN
```

Review is optional. A weak answer becomes a future priority signal; it does not bypass the daily target, allowed window, or ping limit.

## Runtime Component Architecture

```mermaid
flowchart LR
    subgraph Client["External"]
        USER[Telegram user]
        API[Telegram Bot API]
    end
        UNIT[systemd user service<br/>polling only]
        TIMER[systemd user timer<br/>production: active]
        COORD[Production scheduler runner<br/>overlap and failure guards]

    subgraph Runtime["languageNoti Node.js runtime"]
        BOT[Grammy bot<br/>long polling]
        CMD[CommandService]
        EXCB[Exposure callback handler]
        REV[ReviewService and callback handler]
        PLANNER[DailyExposurePlannerRunner]
        SENDER[ExposureSenderRunner]
        REPOS[Prisma repositories]
    end

    subgraph Operator["Linux/Bash operator jobs"]
        PONCE[npm run plan:once]
        SONCE[npm run send:once]
        PREFLIGHT[npm run preflight<br/>sender-state and evidence audits]
    end

    subgraph Data["PostgreSQL 16"]
        ACCOUNT[users and user_settings]
        PROFILE[learning_profiles and vocabulary_items]
        EXPOSURE[exposure_batches, items and events]
        REVIEW[review_sessions, items and answers]
        DAILY[daily_learning_states]
        CORPUS[corpus releases, lexemes,<br/>senses, glosses and examples]
    end

    subgraph Corpus["Offline corpus pipeline"]
        ASSET[data/corpus source and release manifests]
        AUDIT[license, schema and review audit]
        IMPORT[shadow importer]
    end

    USER <--> API
    API <--> BOT
    BOT --> CMD
    UNIT --> BOT
    TIMER --> COORD
    COORD --> PLANNER
    COORD --> SENDER
    BOT --> EXCB
    BOT --> REV
    CMD --> REPOS
    EXCB --> REPOS
    REV --> REPOS

    PONCE --> PLANNER
    SONCE --> SENDER
    PREFLIGHT --> REPOS
    PLANNER --> REPOS
    SENDER --> REPOS
    SENDER --> API

    REPOS <--> ACCOUNT
    REPOS <--> PROFILE
    REPOS <--> EXPOSURE
    REPOS <--> REVIEW
    REPOS <--> DAILY
    REPOS --> CORPUS

    ASSET --> AUDIT
    AUDIT --> IMPORT
    IMPORT --> CORPUS
```

There is no in-process cron loop. The bot handles Telegram updates continuously,
and the active external systemd user timer runs the production planner and sender.
Manual one-shot jobs remain available for diagnostics. The historical pilot timer
is separate and remains disabled.

## User-Local Time Model

```mermaid
flowchart LR
    NOW[Current UTC instant] --> TZ[User IANA timezone]
    TZ --> DATE[User-local learning date]
    TZ --> WINDOW[User-local allowed window]
    DATE --> PLAN[Idempotent plan for profile revision and local date]
    WINDOW --> PLAN
    PLAN --> UTC[Persist due instants in UTC plus local policy snapshots]
    UTC --> CLAIM[Sender due claim]
    CLAIM --> RECHECK[Recheck active status, local date/window, ping count, profile revision]
    RECHECK -->|valid| SEND[Telegram send]
    RECHECK -->|invalid| HOLD[No claim or explicit skipped disposition]
```

The system does not use a country-wide or server-wide “start of day.” The planner derives a local date independently for each user and captures one planning instant. It builds the user's canonical configured slots, excludes slots at or before that instant, and plans only the remaining future slots without moving or renumbering them. Capacity and carryover are recalculated from those remaining slots. The sender then rechecks the local date and current local window at claim time.

There is no fixed 09:00 planning cutoff. Any configured window is a user setting,
not a global operating rule. A same-day run is valid whenever at least one
canonical slot remains strictly in the future; if none remains, the date is
recorded as time-exhausted and no catch-up batch is created. Production scheduling
currently applies each active user stored IANA timezone, including Seoul and
Mexico City. A timezone or policy change does not rewrite already planned batches;
inspect them before changing an active user. See
[User-Local Planning and Timezone Policy](./timezone-planning-policy.md).

## Learning and Corpus Data Boundaries

```mermaid
flowchart TD
    USER[User] -->|has many| LP[LearningProfile]
    LP -->|exactly one active per user| ACTIVE[Active target and explanation language]
    LP -->|owns| VI[VocabularyItem]

    VI -->|manual| CUSTOM[Custom sense<br/>term and meaning supplied by user]
    VI -->|future corpus-backed path| CS[CorpusSense plus selected CorpusGloss]

    RELEASE[Versioned CorpusRelease<br/>immutable payload] --> LEX[CorpusLexeme]
    LEX --> CSENSE[CorpusSense]
    CSENSE --> GLOSS[CorpusGloss]
    CSENSE --> EXAMPLE[CorpusExample]
    RELEASE --> CEFR[CEFR annotations]

    SHADOW[Current de-ko release<br/>shadow and unreviewed] -. blocks user display .-> CS
    REVIEWED[Future reviewed user-display release] --> CS

    VI --> SNAP[Exposure and Review snapshots]
    SNAP --> HISTORY[Historical message remains interpretable<br/>after profile or corpus changes]
```

The current German-Korean release is available for internal audit and synthetic canaries only. It cannot automatically populate a user's vocabulary, because Korean glosses and examples are still marked `unreviewed`.

## Completed Pilot Operation

The 2026-08-27 through 2026-09-02 one-user Asia/Seoul run used the fail-closed coordinator rather than daily manual planning and sending. The timer invoked one bounded tick every five minutes; each tick rejected overlap, checked one eligible active user and sender risk, planned idempotently, and attempted at most one due batch.

```mermaid
flowchart LR
    TIMER[Five-minute systemd timer] --> GUARDS[Scope, overlap, preflight, sender-risk guards]
    GUARDS --> PLAN[Idempotent user-local plan]
    PLAN --> DUE{One batch due?}
    DUE -->|no| END[Exit successfully]
    DUE -->|yes| SEND[Claim and send at most one batch]
    SEND --> CHECK[Post-send risk check and DB reconciliation]
    CHECK --> END
    BOUNDARY[After 2026-09-02] --> OFF[Disable timer]
```

Result: all seven dates were represented, all 26 due batches were sent once, and no sender safety condition triggered. The timer disabled itself after the fixed boundary; command/callback polling was later disabled before the requested data deletion. Manual `plan:once`, `send:once`, and `exposure:once` must not be run unless a new decision authorizes another boundary.

This is a technical continuity result, not a product-success claim. Opened items were 66/84 and Review started for 4/26 batches. Final feedback reported low pressure and a preference for three pings/day, but identified both the disappearing read-only card and the visible source meanings during Review as UX defects. The post-pilot decision is `revise`; see [Pilot Run Closure — 2026-08-27](./pilot-run-closure-2026-08-27.md).

## Safety Invariants

- `/pause` prevents sender claims; `/resume` does not plan or send by itself.
- Only one learning profile is active per user.
- A batch snapshots profile revision, languages, policy, terms, and meanings.
- Sender revalidates user status, local date/window, daily ping count, active profile, and profile revision.
- Planner and sender use idempotency keys and row-level locking to prevent duplicate work.
- Planner recovery preserves an existing full or partial plan and reconstructs missing daily carryover from its stored item counts without overwriting recorded daily activity.
- Review sessions copy their source batch and item snapshots.
- Corpus release payloads and child content are immutable after import; status promotion remains an explicit release action.
- Unreviewed shadow corpus content is not user-displayable and does not auto-create vocabulary.
- `sent_unrecorded` and `failed_unrecorded` are stop conditions requiring operator reconciliation.

## Code Map

| Responsibility | Primary implementation |
| --- | --- |
| Dependency wiring | `src/app.ts` |
| Telegram polling and routing | `src/main.ts`, `src/bot/grammy-bot.ts` |
| Commands and language switch | `src/bot/command-service.ts`, `src/bot/language-command.ts` |
| Daily planning and profile activation | `src/scheduler/daily-planner-runner.ts`, `src/scheduler/planner.ts` |
| Exposure persistence | `src/scheduler/prisma-planner-repository.ts` |
| Sender guards and delivery | `src/exposure/prisma-sender-repository.ts`, `src/exposure/sender.ts` |
| Exposure callbacks | `src/exposure/callback-handler.ts` |
| Review state machine | `src/review/review-service.ts`, `src/review/prisma-review-repository.ts` |
| User, profile and vocabulary persistence | `src/repositories/prisma-repositories.ts` |
| Corpus shadow pipeline | `scripts/audit-de-ko-corpus-seed.mjs`, `scripts/import-de-ko-corpus-shadow.mjs` |
| Data model | `prisma/schema.prisma` |
