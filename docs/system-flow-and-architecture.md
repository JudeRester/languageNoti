# System Flow and Architecture

Status: current

Last verified: 2026-07-20

이 문서는 현재 구현된 Telegram 학습 흐름, 런타임 구성, PostgreSQL 데이터 경계를 한눈에 설명한다. 제품 준비 상태는 [MVP Readiness Snapshot](./m38-mvp-readiness-snapshot.md), 실제 운영 명령은 [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md)이 우선한다.

## Current Runtime Snapshot

| Item | Current state |
| --- | --- |
| Runtime | Ubuntu/Linux, Bash, Node.js 22 |
| Application | one long-polling Grammy bot process |
| Database | host PostgreSQL 16; Docker optional |
| Scheduling | recurring scheduler disabled; operator runs one-shot jobs |
| User | active after `/resume` |
| Notification window | Asia/Seoul, 09:00-21:00, maximum 2 pings/day |
| Active profile | compatibility profile `und -> und`, 0 active words |
| Scheduled profile | `de -> ko`, activation date 2026-07-21, 0 active words |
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

    OP -->|npm run send:once| SEND[Sender claims one due batch]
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

## Same-Day German Test

### Is a database schedule change required?

For the current live state, yes, if the real German Telegram path must be tested on 2026-07-20. The `/language switch de ko` command intentionally schedules the switch for the user's next local date, currently 2026-07-21.

No database change is needed when waiting for the scheduled date or when using the no-external-Telegram synthetic canary.

Changing the date alone is not enough:

1. The scheduled profile has zero words.
2. The German corpus is `shadow` and does not auto-register words.
3. `/add` writes to the profile that is active when the command is received.
4. Planning and sending are manual one-shot jobs.

The least invasive same-day override is to move only the paused profile's `scheduled_activation_on` to the user's current local date. Do not directly flip both profile statuses by hand. The next `plan:once` run performs the active-profile swap under a user-row lock, increments the profile revision, and skips incompatible future batches.

```mermaid
flowchart TD
    CHECK[Confirm user active, correct bot and DB,<br/>no pending or sending batches] --> DATE[Operator changes only<br/>scheduled_activation_on to today]
    DATE --> P1[npm run plan:once]
    P1 --> ACT[Planner atomically activates de -> ko]
    ACT --> EMPTY{Active German words exist?}
    EMPTY -->|no, current state| ADD[User sends at least 3<br/>/add German - Korean commands]
    ADD --> P2[npm run plan:once again]
    EMPTY -->|yes| P2
    P2 --> VERIFY[Inspect planned batch and sender-state]
    VERIFY --> AUTH{Explicitly authorize<br/>a real Telegram send?}
    AUTH -->|no| STOP[Stop without sending]
    AUTH -->|yes, inside 09:00-21:00| SEND[npm run send:once]
    SEND --> INTERACT[Read or Quick review in Telegram]
    INTERACT --> TODAY["/today and database evidence"]
```

Recommended order:

1. Run preflight and confirm the intended user, bot, database, local date, window, and zero sender risk.
2. Back up or record the two profile rows before the override.
3. Move only the scheduled activation date to today.
4. Run `npm run plan:once` once to activate `de -> ko`. With zero words, this should create no batch.
5. Confirm `/language` reports active `de -> ko`.
6. Add at least three manual German-Korean test items through Telegram.
7. Run `npm run plan:once` again and inspect the batch before sending.
8. Run `npm run send:once` only with explicit real-send authorization and while inside the configured window.
9. Exercise Read or Quick review, then capture `/today` and database evidence.

Because a three-word plan receives the first slot at 09:00, a batch created later in the same allowed window is already due and `send:once` may send it immediately. Never use `send:once` as a read-only check.

For a formal M42/M20 evidence run, use the clean same-commit evidence procedure in [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md); an ad-hoc same-day test does not satisfy that release gate.

## Safety Invariants

- `/pause` prevents sender claims; `/resume` does not plan or send by itself.
- Only one learning profile is active per user.
- A batch snapshots profile revision, languages, policy, terms, and meanings.
- Sender revalidates user status, local date/window, daily ping count, active profile, and profile revision.
- Planner and sender use idempotency keys and row-level locking to prevent duplicate work.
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
