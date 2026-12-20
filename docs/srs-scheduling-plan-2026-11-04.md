# SRS 스케줄링 구현 계획 — 2026-11-04

Status: draft — 계획 승인 완료, 구현 시작 전. 구현이 끝나면 `current`로 갱신한다.

범위: Node.js 24 업그레이드, 하루 신규 단어 할당, 단어별 간격 반복(고정 사다리와 FSRS), Review 평가 4단계 전환.

## 0. 작업자 인계 맥락

다음 작업자는 이 절을 먼저 읽는다. 아래 내용은 2026-11-04 제품 책임자(Jude)와의 계획 대화에서 확정한 것이다.

### 출발점

- **사용자 보고**: 사용자가 Review에서 "학습 완료"를 표시하지 않으면 같은 단어가 매일 반복 발송된다. 요청은 두 가지다. 매일 신규 단어가 반드시 포함되어야 하고, 기존 단어는 복습 간격에 따라 돌아와야 한다.
- **현재 진행 상태**: 계획만 확정됐고 코드는 아직 바꾸지 않았다. 구현은 Task 1(Node 24 업그레이드)부터 시작한다.
- **기준 상태**: 커밋 `5e45b88` 기준, Node v22.23.1에서 build 통과, 테스트 368/368 통과, static audit 필수 실패 0, `corpus:seed:de-ko:audit` 통과를 확인했다. 작업 트리에 미커밋 변경은 없다.
- **같은 날 커밋한 관련 변경**:
  - `436b72c`: 이 계획 문서를 추가했다.
  - `f28d945`: 코퍼스 노출을 `active` release로 제한하고 예문 규칙 검사기를 추가했다. 다른 작업자가 남긴 변경을 검증한 뒤 커밋한 것이다.
  - `5e45b88`: 아키텍처 재평가 담론 문서를 추가했다.

### 결정 이력

| 순서 | 질문 | 선택 | 기각한 대안과 이유 |
| --- | --- | --- | --- |
| 1 | 신규 단어 출처 | 미노출 `/add` 단어를 먼저, 부족하면 코퍼스 | `/add`만 쓰면 등록이 멈출 때 신규 단어가 끊긴다. 코퍼스만 쓰면 30 sense라 금방 바닥난다. |
| 2 | 간격 방식 | 고정 사다리로 시작하고, 계산 함수를 분리해 나중에 교체 | SM-2를 바로 쓰면 상태와 조정 값이 늘어난다. |
| 3 | Review 없이 노출만 된 단어 | 노출을 약한 성공으로 보고 칸을 올림. 테스트에서 틀리면 간격 초기화 | 노출로 칸을 올리지 않으면 Review를 안 하는 사용자(대부분)는 반복이 계속된다. |
| 4 | 신규 단어 수 표기 | 소수면 비율(0.25 = 25%), 정수면 고정 개수 | 비율만 또는 고정 개수만 쓰는 안 |
| 5 | 복습 단어가 부족하거나 넘칠 때 | 부족하면 신규로 채우고, 넘치면 미룬다 | 빈자리를 비우면 하루 발송량이 줄고, 때가 안 된 복습 단어로 채우면 지금의 반복 문제가 돌아온다. |
| 6 | 기존 단어 초기화 | 노출 횟수로 칸을 정하고, 최근 답이 `unknown`이면 첫 칸 | 전부 첫 칸으로 두면 첫 며칠에 복습이 몰린다. |
| 7 | `/settings new` | 기본값 0.25만 쓰고, 명령 공개는 구현 후 판단 | — |
| 8 | 선택 로직 롤아웃 | `SRS_SCHEDULING_ENABLED` 플래그 | 플래그 없이 바로 바꾸면 되돌릴 때 코드 배포가 필요하다. |
| 9 | FSRS 범위 | 평가 4단계 + FSRS 정책 추가, `SRS_POLICY` 기본 `ladder`, 시뮬레이션으로 비교 | FSRS를 바로 쓰면 Review 답이 12건뿐이라 기본 파라미터 품질을 확인할 수 없다. |
| 10 | 평가 버튼 | 기존 3버튼 한 줄 + `너무 쉬워요` 둘째 줄. 힌트를 썼거나 20초를 넘긴 `알아요`는 Hard | 버튼 4개를 한 줄에 두면 Review 진입률(15.4%)이 더 떨어질 수 있다. |
| 11 | FSRS에서 노출만 된 단어 | Hard로 반영 | Good으로 반영하면 예측이 낙관적이 된다. 사다리로만 처리하면 FSRS 상태가 비어 있다. |
| 12 | FSRS 구현 | Node 24로 올리고 `ts-fsrs` v6 사용 | v5 고정이나 직접 구현. Node 보안 업데이트가 어차피 필요하다는 판단이다. |

### 작업 규칙

- **운영 서비스 재시작은 사전 승인을 받는다.** Node 전환(`nvm alias default 24`)과 bot, admin, scheduler unit 재시작은 실행 직전에 제품 책임자에게 확인받는다. 코드 변경, build, 테스트는 바로 진행해도 된다.
- **migration 전에 백업한다.** live DB에 migration이나 backfill `--apply`를 실행하기 전에 `pg_dump` 백업을 남긴다. backfill은 dry-run 결과를 먼저 보여준다.
- **플래그 기본값은 꺼둔다.** `SRS_SCHEDULING_ENABLED`의 기본값은 `false`, `SRS_POLICY`의 기본값은 `ladder`다. 운영에서 켜는 일은 5장 절차를 따르고 따로 승인받는다.
- **코퍼스 release는 활성화하지 않는다.** 코퍼스 release를 `active`로 올리는 일은 이 계획의 범위 밖이다. 현재 사용자 노출은 막혀 있다(README 기준 `shadow`).
- **과거 기록 문서는 고치지 않는다.** implementation log, run closure, 지난 runbook은 historical 문서다. Node 버전 표기는 현재 상태 문서 4개(Task 1)만 갱신한다.
- **커밋 범위를 분리한다.** 작업 트리에 다른 작업자의 변경이 있으면 섞지 않는다. 검증하고 성격별로 따로 커밋한다.
- **재평가 담론의 승인 경계를 지킨다.** [아키텍처 및 학습 스택 재평가 담론](./architecture-and-learning-stack-reassessment-2026-10-01.ko.md)은 DB 이관, Prisma 제거, Node.js 교체를 승인하지 않았다. 이 계획의 Node 22→24는 같은 런타임의 버전 업그레이드이고, 스키마 변경은 additive migration이라 이 경계와 충돌하지 않는다고 판단했다. 범위를 넘는 변경(예: ORM 교체)이 필요해지면 멈추고 승인을 받는다.

### 코드 진입점

| 영역 | 파일 | 확인할 지점 |
| --- | --- | --- |
| 하루 후보 선택 | `src/carryover/priority-selector.ts` | `selectNextExposureCandidates`. 플래그가 꺼지면 계속 쓰는 기존 경로 |
| Planner runner | `src/scheduler/daily-planner-runner.ts` | `runOnce`, 코퍼스 보충 부족분 계산, `listReviewSignals` |
| 슬롯과 batch | `src/scheduler/planner.ts` | `planExposureBatches`. 바꾸지 않는다 |
| 발송 기록 | `src/exposure/prisma-sender-repository.ts` | `lastExposedAt`·`exposureCount` 갱신 트랜잭션 |
| Review 기록 | `src/review/prisma-review-repository.ts` | `reviewCount`·`mistakeCount` 갱신 트랜잭션, `recall_pending` 가드 |
| Review 버튼과 callback | `src/review/messages.ts`, `src/review/callback-data.ts` | 버튼 3개, `rv:a:{session}:{seq}:{result}` |
| 코퍼스 보충 | `src/corpus/corpus-study-seeder.ts`, `src/corpus/corpus-exposure-source.ts` | `active` release만 조회 |
| 환경 변수 | `src/config/env.ts` | `parseBooleanFlag` 패턴 |
| 기본 설정값 | `src/domain/defaults.ts` | 하루 10개, 09:00–21:00, 하루 2회, 최소 간격 90분 |

### 확인하지 않은 것

- live DB의 사용자별 단어 수, 노출 횟수 분포, 코퍼스 release 상태는 조회하지 않았다. 반복 문제의 실제 규모는 Task 8 dry-run에서 처음 확인된다.
- `ts-fsrs` v6이 FSRS-7을 기본으로 쓴다는 것은 README에서 확인했다. 단기 학습 단계를 끄는 옵션 이름, 최대 간격 옵션 이름, 파라미터 고정 방법은 Task 3에서 API 문서로 확인한다.
- Node 24에서 Prisma, grammY, Vitest가 문제없이 도는지는 Task 1에서 확인한다.

## 1. 문제

- **같은 단어 반복**: 하루 후보는 `selectNextExposureCandidates`(`src/carryover/priority-selector.ts`)가 `lastExposedAt` 오름차순으로 기존 단어를 순환시킨다. 새 단어가 들어오는 경로는 사용자의 `/add`와 코퍼스 자동 보충 두 가지뿐이다. 코퍼스 자동 보충은 `CORPUS_AUTO_ADD_ENABLED`가 기본 `false`이고, 켜더라도 `active` release만 쓰는데 현재 코퍼스는 전부 `shadow`다. 그래서 단어 풀이 작으면 같은 단어가 매일 반복된다.
- **다음 복습일 없음**: `vocabulary_items`에는 `lastExposedAt`, `lastReviewedAt`, `exposureCount`, `reviewCount`, `mistakeCount`만 있다. 다음 복습일, 간격, 난이도를 저장하는 필드가 없다.
- **약한 단어 표시가 풀리지 않음**: `listReviewSignals`(`src/scheduler/daily-planner-runner.ts`)는 `unsure`/`unknown` 답만 조회한다. 그래서 나중에 같은 단어를 `known`으로 답해도 그 답이 반영되지 않고, 최근 `2 × dailyTargetCount`건 안에 약한 답이 남아 있으면 계속 우선 노출된다.
- **명시적 carryover 미사용**: production runner는 `carryoverItems: []`를 넘긴다. 다음 날로 넘어가는 동작은 `lastExposedAt` 정렬의 부수 효과로만 일어난다.
- **평가 3단계**: Review 답은 `known`/`unsure`/`unknown` 3단계다. FSRS는 Again/Hard/Good/Easy 4단계를 전제로 한다.
- **Node 버전**: FSRS 공식 TypeScript 구현인 `ts-fsrs` v6은 Node.js 24 이상을 요구한다. 현재 `package.json`은 `"node": ">=22.0.0"`이다. Node 보안 업데이트도 별도로 필요하다.

## 2. 결정 사항

| 항목 | 결정 |
| --- | --- |
| Runtime | Node.js 24 LTS로 올리고 `ts-fsrs` v6을 쓴다. |
| 신규 단어 출처 | 아직 노출하지 않은 `/add` 단어를 먼저 쓰고, 부족하면 코퍼스로 채운다. 둘 다 없으면 복습 단어만 보내고 `/today`에 "신규 단어 없음"을 표시한다. |
| 신규 단어 수 | 값 `v`가 정수(0 포함)면 고정 개수다. `0 < v < 1`이면 비율로 보고 `max(1, ceil(target × v))`개를 쓴다. 그 밖의 값은 거부한다. 기본값은 `0.25`다. |
| 신규 단어 수 설정 | 기본값만 사용한다. DB 컬럼은 만들어 두고, `/settings new` 명령 공개 여부는 구현이 끝난 뒤 판단한다. |
| 자리 배분 | 복습 단어가 부족하면 남은 자리를 신규 단어로 더 채운다. 복습 단어가 넘치면 Again 평가 단어를 먼저, 그다음 오래 밀린 순으로 고르고 나머지는 다음 날로 미룬다. 신규 최소치는 항상 지킨다. |
| 간격 정책 | 고정 사다리와 FSRS를 둘 다 구현하고 `SRS_POLICY=ladder\|fsrs`로 고른다. 기본값은 `ladder`다. 두 정책의 상태는 항상 함께 기록한다. |
| 선택 로직 전환 | `SRS_SCHEDULING_ENABLED` 플래그로 켠다. 기본값은 `false`이고, 꺼져 있으면 현재 선택 로직을 그대로 쓴다. |
| 평가 버튼 | 첫 줄은 `몰라요`(Again), `애매해요`(Hard), `알아요`(Good), 둘째 줄은 `너무 쉬워요`(Easy)다. 힌트를 쓰고 `알아요`를 누르거나 응답이 20초를 넘으면 Hard로 기록한다. |
| 노출만 된 단어 | 사다리에서는 노출될 때마다 한 칸 올린다. FSRS에서는 Hard 평가로 반영한다. |
| 사다리와 평가 | 사다리는 1→3→7→14→30일이다. Again이면 1일 칸으로 초기화한다. Hard면 이번 노출로 오른 칸을 되돌린다(0 아래로는 내려가지 않는다). Good이면 변화가 없다. 노출 때 이미 올렸으므로 두 번 올리지 않는다. Easy면 한 칸 더 올린다. |
| 기존 단어 초기화 | 사다리는 `min(exposureCount − 1, 4)` 칸에서 시작하고, 다음 복습일은 마지막 노출일에 해당 칸 간격을 더한 날이다. 최근 Review 답이 Again(`unknown`)이면 첫 칸으로 둔다. FSRS는 노출 기록과 Review 기록을 시간순으로 다시 적용해서 상태를 계산한다. |
| 과거 Telegram 메시지 | 이미 보낸 메시지의 callback `known`/`unsure`/`unknown`은 계속 받아서 각각 Good/Hard/Again으로 변환한다. |
| `/remove` 후 재등록 | 기존 간격 상태를 유지한다. |

### 판단 근거

- **사다리를 기본값으로 둔 이유**: FSRS의 장점은 사용자의 복습 기록으로 파라미터를 맞추는 데서 나온다. 파일럿 전체 Review 답은 12건이고, Review를 시작한 batch는 26개 중 4개(15.4%)뿐이었다. 기본 파라미터의 품질을 이 데이터로는 확인할 수 없다. 그래서 정책 비교 시뮬레이션(Task 12)을 본 뒤 FSRS 전환을 결정한다.
- **플래그 방식을 쓴 이유**: 기록 경로는 항상 켜 두고 선택 경로만 플래그로 바꾼다. 배포 후 플래그를 끈 채로 칸과 복습일이 맞게 쌓이는지 먼저 확인할 수 있다. 문제가 생기면 코드 rollback이나 migration rollback 없이 환경 변수를 `false`로 바꾸고 scheduler를 재시작하면 된다. 저장소의 `MULTILINGUAL_PROFILES_ENABLED`와 같은 운영 방식이다. 안정화가 확인되면 기존 선택 경로를 지우는 정리 작업이 한 번 필요하다.
- **버튼 수를 늘리지 않은 이유**: Review 진입률이 이미 낮다. 첫 줄은 기존과 같은 3개 버튼을 유지하고, Hard와 Good 구분은 이미 저장 중인 `hintUsed`와 `responseTimeMs`로 판정한다.
- **노출을 Hard로 반영하는 이유**: Good으로 반영하면 기억 여부를 확인하지 않은 노출이 성공으로 기록되어 FSRS 예측이 실제보다 낙관적이 된다. Hard는 간격을 더 천천히 늘린다.
- **참고 자료**: 말해보카 내부 로직(힌트 사용, 응답 시간 반영 등)을 설명한 자료는 출처가 확인되지 않아 설계 근거로 쓰지 않았다. FSRS 정보는 [FSRS 저장소](https://github.com/open-spaced-repetition/free-spaced-repetition-scheduler), [Anki 문서](https://docs.ankiweb.net/faqs/what-spaced-repetition-algorithm), [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs)를 참고했다.

## 3. 설계

```mermaid
flowchart TB
  subgraph Write["쓰기 경로 (항상 켜짐)"]
    E[발송 기록] -->|ladder: +1 칸<br/>fsrs: Hard| ST[(vocabulary_items<br/>srs_step, srs_due_on<br/>fsrs_*, fsrs_due_on)]
    RV[Review 답<br/>rating 1-4] -->|ladder 규칙 / fsrs review| ST
  end
  subgraph Select["선택 경로 (SRS_SCHEDULING_ENABLED)"]
    ST --> DUE{SRS_POLICY의<br/>due_on <= 오늘}
    DUE --> MIX[selectDailyMix<br/>신규 quota 보장]
    NEW[미노출 단어: manual 먼저, corpus 다음] --> MIX
    MIX --> PLAN[planExposureBatches<br/>기존 슬롯/batch 로직]
  end
  SIM[srs:simulate<br/>읽기 전용 비교] -.-> ST
```

### 간격 정책 인터페이스

- `src/srs/interval-policy.ts`에 `Rating`(1–4) 타입과 `IntervalPolicy` 인터페이스를 정의한다.
- 인터페이스 함수는 `afterExposure(state, at, timezone)`와 `afterReview(state, rating, at, timezone)` 두 개다.
- `src/srs/ladder-policy.ts`와 `src/srs/fsrs-policy.ts`가 같은 인터페이스를 구현한다.
- FSRS 설정:
  - 이 봇은 하루 단위로 계획하므로 분 단위 단기 학습 단계를 끈다.
  - 목표 기억률은 0.9, 최대 간격은 365일이다.
  - 모델 버전(FSRS-6 또는 FSRS-7)과 파라미터를 상수로 고정해서 라이브러리를 업데이트해도 결과가 바뀌지 않게 한다.
  - FSRS 카드 객체와 DB 컬럼 사이의 변환은 `fsrs-policy.ts` 안에서만 한다.
- `fsrs_due_on`은 FSRS가 계산한 다음 복습 시각을 사용자 현지 날짜로 바꾼 값이다.

### 하루 배합 규칙

1. 신규 할당량 `q = min(resolveNewWordCount(target, v), 미노출 단어 수)`를 계산한다.
2. 복습일이 된 단어(선택한 정책의 `due_on <= 오늘`)에서 `target − q`개를 고른다. 정렬은 Again 평가 단어가 먼저, 그다음 복습일이 오래 지난 순이다.
3. 아직 자리가 남으면 신규 단어를 더 채운다.
4. 신규 단어가 부족하면 그 자리를 남은 복습 단어로 채운다.
5. 결과는 복습과 신규를 번갈아 섞는다. 시간 슬롯이 부족해 끝부분이 잘려도 신규 단어가 한꺼번에 빠지지 않게 하기 위해서다.
6. 코퍼스 보충 수는 `max(q, target − 복습 후보 수) − 미노출 단어 수`다. 현재 공식은 `dailyTargetCount − 미노출 단어 수`다.

### 스키마 변경 (additive)

| 테이블 | 컬럼 | 비고 |
| --- | --- | --- |
| `vocabulary_items` | `srs_step INT NULL` | NULL이면 아직 노출 안 된 단어 |
| `vocabulary_items` | `srs_due_on DATE NULL` | 사다리 기준 다음 복습일(사용자 현지 날짜) |
| `vocabulary_items` | `fsrs_stability`, `fsrs_difficulty`, `fsrs_state`, `fsrs_reps`, `fsrs_lapses`, `fsrs_last_at` | FSRS 카드 상태 |
| `vocabulary_items` | `fsrs_due_on DATE NULL` | FSRS 기준 다음 복습일(사용자 현지 날짜) |
| `vocabulary_items` | `last_rating SMALLINT NULL` | 가장 최근 Review 평가. 약한 단어 판단에 쓴다 |
| `review_answers` | `rating SMALLINT NULL` | 1–4. 기존 `result` enum은 유지하고, Easy는 `result=known`으로 저장한다 |
| `user_settings` | `new_word_quota NUMERIC(6,4) DEFAULT 0.25` | 신규 단어 수 설정값 |
| `daily_learning_state` | `new_planned_count INT DEFAULT 0` | 그날 계획된 신규 단어 수 |

모든 컬럼은 NULL을 허용하거나 기본값을 둔다. 기존 3값 `result` 컬럼을 유지해서 기존 Review 요약과 통계가 깨지지 않게 한다.

## 4. 작업 목록

### Task 1: Node.js 24 업그레이드

- 목표: Node 24 LTS에서 build와 전체 테스트를 통과시키고, bot, admin, scheduler 서비스가 Node 24로 실행되게 한다.
- 변경 대상:
  - `nvm install 24`, `.nvmrc` 추가 또는 갱신
  - `package.json`의 engines를 `>=24.0.0`으로 변경, `@types/node`를 24로 올림
  - `scripts/static-contract-audit.sh`(101행)와 `.ps1`의 engines 검사 패턴
  - `scripts/preflight-diagnostics.sh`(71–72행)와 `.ps1`의 최소 버전
  - `package-lock.json` 재생성
  - 현재 상태 문서 4개: `README.md`, `docs/linux-runtime-standard.md`, `docs/system-flow-and-architecture.md`, `docs/mvp-readiness-snapshot.md`. 과거 기록인 implementation log와 runbook은 고치지 않는다.
- 운영 전환: `run-*-service.sh`는 `nvm.sh`를 불러와 nvm의 default 버전을 쓴다. 그래서 `nvm alias default 24` 후 세 unit을 재시작하면 서비스가 바뀐다. 되돌릴 때는 `nvm alias default 22` 후 재시작한다.
- 테스트: Node 24에서 `npm ci`, `prisma:validate`, `prisma:generate`, build, 전체 테스트(현재 360개). `tests/scheduler/production-scheduler-script.test.ts`와 `tests/pilot/coordinator-script.test.ts`의 버전 관련 기대값도 확인한다.
- 완료 기준: `systemctl --user`의 세 unit이 active이고, 실행 중인 프로세스의 `node --version`이 24.x다.

### Task 2: 간격 정책 인터페이스와 사다리 구현

- 목표: `src/srs/interval-policy.ts`와 `src/srs/ladder-policy.ts`를 만든다.
- 날짜 더하기 helper는 `src/time/local-date.ts`에 추가한다.
- 테스트:
  - 첫 노출이면 step 0, 다음 복습일 +1일
  - 30일 칸에서 더 올라가지 않음
  - Again/Hard/Good/Easy 규칙대로 칸이 바뀜, Hard로 0 아래로는 안 내려감
  - 월말과 연말을 넘는 날짜, UTC 날짜와 현지 날짜가 다른 timezone 경계

### Task 3: FSRS 정책 구현

- 목표: `ts-fsrs` v6로 `src/srs/fsrs-policy.ts`를 만든다. 설정은 3장의 FSRS 설정을 따른다.
- 테스트:
  - 새 단어에 Again/Hard/Good/Easy를 주면 간격이 이 순서로 커짐
  - Good을 연속으로 주면 간격이 늘어남
  - Again이면 lapses가 1 늘어남
  - 같은 입력이면 항상 같은 결과
  - 같은 날 노출과 Review가 연달아 들어와도 오류 없음

### Task 4: 신규 할당량 계산

- 목표: `src/srs/new-word-quota.ts`에 `parseNewWordQuota`와 `resolveNewWordCount`를 만든다.
- 테스트: `0.25`와 target 10이면 3, `0.25`와 target 1이면 1, `3`이면 3, `0`이면 0, `1.5`·`-1`·`abc`는 거부, target보다 큰 고정 개수는 target으로 제한.

### Task 5: 스키마 migration과 타입 매핑

- 목표: 3장의 컬럼을 additive migration으로 추가하고, record 타입과 Prisma·in-memory repository 매핑에 반영한다.
- 지침: migration을 적용하기 전에 `pg_dump`로 백업한다.
- 테스트: `prisma:validate`, 새 필드가 매핑에서 왕복하는지, 기존 테스트 전체 통과.

### Task 6: 평가 4단계와 Telegram 버튼

- 목표:
  - `deriveRating(answer, hintUsed, responseTimeMs)`를 만든다. 느린 응답 기준은 상수 20초로 두고, 시뮬레이션 결과를 보고 조정한다.
  - `src/review/messages.ts`의 버튼을 2줄로 바꾼다.
  - `src/review/callback-data.ts`가 `easy`를 추가로 받고, 옛 값 `known`/`unsure`/`unknown`도 계속 받게 한다.
  - `review_answers.rating`을 저장한다. Easy는 `result=known`, `rating=4`다.
  - Review 요약(`ReviewSummary`)에 Easy 수를 반영한다.
- 테스트:
  - callback 문자열이 Telegram 제한인 64바이트 이하
  - 옛 callback 파싱
  - 힌트를 쓰고 `알아요`면 Hard, 20초를 넘겨 `알아요`면 Hard
  - Easy 저장값
  - 메시지 포맷
- 완료 기준: sandbox bot에서 Review를 진행하고 DB의 `rating` 값을 확인한다.

### Task 7: 쓰기 경로에 두 정책 상태 반영

- 목표:
  - 발송 기록 트랜잭션(`src/exposure/prisma-sender-repository.ts`, `lastExposedAt` 갱신 지점)에서 `afterExposure`를 두 정책에 적용한다.
  - Review 답 트랜잭션(`src/review/prisma-review-repository.ts`, `reviewCount`·`mistakeCount` 갱신 지점)에서 `afterReview`를 두 정책에 적용하고 `last_rating`을 저장한다.
- 지침: 현지 날짜는 사용자 timezone으로 계산한다. 기존 중복 처리 방지 가드 안에서만 갱신한다. Review 쪽에는 이미 `recall_pending` 상태 검사가 있다.
- 테스트: 발송하면 두 상태가 갱신됨, 같은 발송을 두 번 기록해도 한 번만 반영됨, Again이면 사다리 초기화와 FSRS lapses 증가, 같은 callback이 중복으로 와도 한 번만 반영됨.

### Task 8: 기존 단어 초기화 스크립트

- 목표: `npm run srs:backfill -- --dry-run|--apply`를 만든다. 계산 규칙은 2장의 "기존 단어 초기화"를 따른다. FSRS는 `exposure_events`(Hard)와 `review_answers`(rating이 없으면 옛 값을 변환)를 시간순으로 다시 적용한다.
- 지침: 여러 번 실행해도 결과가 같아야 한다. 상태가 NULL인 단어만 갱신한다. dry-run은 변경 건수와 샘플만 출력한다.
- 테스트: 노출 1회는 step 0, 5회 이상은 step 4, 최근 답이 Again이면 step 0, FSRS 재적용 결과가 Task 7의 실시간 갱신 결과와 같음, 두 번 실행해도 변화 없음.
- 완료 기준: 실제 활성 사용자 2명에 대한 dry-run 출력을 확인한다.

### Task 9: 하루 배합 선택기

- 목표: `selectDailyMix({ target, quotaValue, today, policy, vocabulary })`를 만든다. 출력은 기존 `PrioritySelection` 형태에 `newCount`, `reviewCount`, `noNewWords`를 더한 것이다.
- 테스트:
  - target 10, quota 0.25면 신규 3 + 복습 7
  - 복습 후보가 2개면 복습 2 + 신규 8
  - 복습 후보가 20개면 복습 7 + 신규 3, 나머지 13개는 carryover
  - quota 0이면 복습만, 신규 단어가 없으면 `noNewWords`가 true
  - Again 먼저, 오래 밀린 순
  - manual 단어가 corpus 단어보다 먼저
  - 복습과 신규가 번갈아 배치됨
  - 정책에 따라 다른 복습일 컬럼을 씀
  - 결과에 중복 단어 없음

### Task 10: Planner runner 연결

- 목표:
  - `src/config/env.ts`에서 `SRS_SCHEDULING_ENABLED`(기존 `parseBooleanFlag` 패턴)와 `SRS_POLICY`를 파싱하고 `.env.example`에 추가한다.
  - 플래그가 켜지면 `DailyExposurePlannerRunner`가 `selectDailyMix`를 쓴다.
  - 코퍼스 보충 수를 새 공식으로 바꾸고 `new_planned_count`를 기록한다.
- 테스트: 플래그를 끄면 기존 결과와 같음, 켜면 복습일 전 단어는 제외되고 신규 단어가 매일 포함됨, 코퍼스 요청 수가 새 공식대로 계산됨, `SRS_POLICY`에 따라 결과가 달라짐.
- 완료 기준: 테스트 DB에서 사흘 치 `plan:once`를 연속 실행해 매일 다른 신규 단어가 나오고 복습 단어가 간격대로 돌아오는 것을 확인한다.

### Task 11: `/today` 표시

- 목표: `/today`에 "신규 N / 복습 M"을 표시하고, `noNewWords`일 때 "추가할 신규 단어가 없습니다. /add로 등록하세요"를 표시한다.
- 테스트: 메시지 포맷.

### Task 12: 정책 비교 시뮬레이션

- 목표: `npm run srs:simulate`를 만든다. 합성 답 패턴(성실형, 노출만 하는 형, 자주 틀리는 형)과 실제 DB를 읽기 전용으로 다시 적용한 결과로 두 정책을 비교한다.
- 비교 항목: 30일·90일 동안의 하루 복습량, 신규 단어 수, 평균 간격, 미뤄진 단어 수.
- 지침: DB에 쓰지 않는다. 결과는 `evidence/`가 아니라 표준 출력과 선택적 JSON 파일로 낸다.
- 테스트: 합성 시나리오 결과의 snapshot 일치, DB 쓰기 호출 없음.

### Task 13: 검증과 롤아웃 문서

- 목표: build, `scripts/static-contract-audit.sh`, 전체 테스트를 통과시키고 5장의 롤아웃 절차를 `NEXT-RUNTIME-STEPS.md`와 운영 문서에 반영한다.
- 완료 기준: 검증 결과와 다음 현지 날짜의 계획 요약(사용자별 신규·복습 수)을 확인한다.

## 5. 롤아웃 절차

1. `pg_dump`로 DB를 백업한다.
2. Node 24로 전환한다(`nvm alias default 24`, 세 unit 재시작).
3. migration을 적용한다(`npm run prisma:migrate:deploy`).
4. `srs:backfill --dry-run`으로 변경 내용을 확인한 뒤 `--apply`로 적용한다.
5. bot과 scheduler unit을 재시작한다.
6. 며칠간 `SRS_SCHEDULING_ENABLED=false`로 두고 발송과 Review 때마다 칸과 복습일이 맞게 쌓이는지 DB에서 확인한다.
7. `SRS_SCHEDULING_ENABLED=true`, `SRS_POLICY=ladder`로 켜고 scheduler를 재시작한다.
8. 다음 현지 날짜의 계획에서 사용자별 신규·복습 수를 확인한다.
9. 시뮬레이션 결과를 보고 `SRS_POLICY=fsrs` 전환 여부를 판단한다.

되돌리기: 선택 로직은 `SRS_SCHEDULING_ENABLED=false` 후 scheduler 재시작으로 원래 동작으로 돌아간다. 스키마는 additive라서 이전 app release도 그대로 동작한다. Node는 `nvm alias default 22` 후 재시작한다.

## 6. 남은 결정

- `/settings new` 명령 공개 여부: 구현 완료 후 판단한다.
- `SRS_POLICY` 기본값의 `fsrs` 전환: Task 12 시뮬레이션과 실제 Review 데이터를 보고 판단한다.
- 느린 응답 기준 20초 조정: 시뮬레이션과 `responseTimeMs` 분포를 보고 판단한다.
- 코퍼스 release 활성화: 이 계획의 범위 밖이다. 코드가 완성되어도 release를 `active`로 올리는 별도 운영 결정이 있어야 코퍼스 보충이 실제로 동작한다. 현재 de-ko 코퍼스는 30 sense라 하루 신규 3개 기준으로 약 10일 분량이다.
- 기존 선택 경로 제거: 새 선택 로직이 안정화된 뒤 정리 작업으로 진행한다.
