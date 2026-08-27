# System Flow and Architecture

Status: current

Last verified: 2026-08-27

이 문서는 현재 구현된 Telegram 학습 흐름, 런타임 구성, PostgreSQL 데이터 경계를 한눈에 설명한다. 제품 준비 상태는 [MVP Readiness Snapshot](./m38-mvp-readiness-snapshot.md), 실제 운영 명령은 [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md)이 우선한다.

## Current Runtime Snapshot

| Item | Current state |
| --- | --- |
| Runtime | Ubuntu/Linux, Bash, Node.js 22 |
| Application | long-polling Grammy bot active under `language-noti-bot.service`; enabled, zero restarts |
| Database | host PostgreSQL 16; Docker optional |
| Scheduling | narrow one-user five-minute coordinator active; broader recurring scheduling no-go |
| Release gate | new 2026-08-27–09-02 run active; M6 incomplete until final metrics |
| User | active; Day 1 pending first actual send |
| Notification window | Asia/Seoul; user-configured, current snapshot 16:00-21:00; maximum 2 pings/day |
| Active profile | `de -> ko`, revision 3, 12 manual/custom senses |
| New pilot plan | 2026-08-27: two six-item batches at 16:00 and 18:30 KST; zero early sends |
| Closed restart boundary | 2026-08-19–25: one represented six-item send date; six dates lack evidence |
| Pre-gate exposure | 2026-07-22: one six-item send, six opens, three Review answers |
| Reconciled batch | one undelivered prior-date batch marked `skipped(expired_learning_date)` |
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
        TIMER[systemd user timer<br/>five minutes]
        COORD[Pilot coordinator<br/>scope/risk/overlap guards]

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

There is no in-process cron loop. The bot handles Telegram updates continuously, while planning and sending remain explicit one-shot operator jobs until the recurring-scheduler decision is approved.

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

There is no fixed 09:00 planning cutoff. The user's current window snapshot is `16:00-21:00`; any configured window is a user setting, not a global operating rule. A same-day run is valid whenever at least one canonical slot remains strictly in the future; if none remains, the date is recorded as time-exhausted and no catch-up batch is created. Multi-timezone recurring automation, DST/timezone-change handling, and late sender execution remain pending under M33. See [User-Local Planning and Timezone Policy](./timezone-planning-policy.md).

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

## Pilot Start And Daily Operation

### Is a database schedule change required?

No. The German-to-Korean profile is active at revision 3 and owns 12 manually confirmed custom senses. The earlier same-day activation procedure is complete and must not be repeated.

The user remains active. Command/callback polling runs independently, and the separate fail-closed pilot timer owns the 2026-08-27 through 2026-09-02 plan/send cadence. `/pause` and `/resume` remain persistent opt-out/opt-in controls, not daily scheduling commands. Do not invoke manual plan/send commands alongside the timer.

```mermaid
flowchart TD
    CHECK[Confirm correct commit, bot, DB,<br/>user timezone, status, and sender risk 0] --> ACTIVE{User active?}
    ACTIVE -->|no| RESUME[User sends /resume once]
    ACTIVE -->|yes| PLAN[npm run plan:once]
    RESUME --> PLAN
    PLAN --> FUTURE{Any canonical slot strictly<br/>after the planning instant?}
    FUTURE -->|no| EXHAUSTED[Record time exhaustion;<br/>create no catch-up batch]
    FUTURE -->|yes| VERIFY[Inspect planning instant, excluded slots,<br/>remaining local/UTC slots, and snapshots]
    VERIFY --> DUE{At intended due slot?}
    DUE -->|no| WAIT[Wait without calling sender]
    WAIT --> DUE
    DUE -->|yes| SEND[npm run send:once]
    SEND --> INTERACT[Read or Quick review in Telegram]
    INTERACT --> TODAY["/today, DB reconciliation,<br/>and M46 daily evidence"]
```

Daily order:

1. Confirm the intended commit, user, bot, database, timezone, configured window, profile, vocabulary, notification status, and sender risk.
2. Use `/resume` only if the user is paused and has chosen to opt back in; an already-active user does not repeat it daily.
3. Run `plan:once` while at least one configured canonical slot remains in the future. Inspect the captured planning instant, elapsed slots, selected slot sequence, and local/UTC schedule values.
4. At each intended due slot, verify the due count matches the intended sends, then run sender-state diagnostics, `send:once`, and diagnostics again. The current job can process up to 10 due batches.
5. Reconcile Telegram delivery, exposure/Review rows, and `/today`.
6. Fill M46 and apply the continue/pause/stop decision.

If no configured canonical slot remains strictly after the planning instant, create no batch and record the date as time-exhausted. Do not move elapsed slots forward, compress the schedule, or create a catch-up burst. Never use `send:once` as a read-only check.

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
