# 제품 아키텍처 (코드 구조)

상태: active — 2026-09-28 소스 직접 확인

이 문서는 **코드가 어떻게 구성되어 있고 어디를 고쳐야 하는지**를 설명한다. 역할 분담:

| 질문 | 문서 |
| --- | --- |
| 왜 이 스택인가 (선택 근거·대안) | [Technical Architecture](../Projects/Telegram%20SRS%20Bot/Technical%20Architecture.md) |
| 지금 런타임이 어떤 상태인가 (흐름도·스냅샷) | [System Flow and Architecture](./system-flow-and-architecture.md) |
| **코드가 어떻게 나뉘어 있나 (이 문서)** | 본 문서 |
| 지금 무슨 명령을 실행하나 | [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md) |

## 한 줄 요약

포트-어댑터(ports & adapters) 구조다. 순수 도메인 로직과 PostgreSQL 접근이 **좁은 repository 인터페이스**로 분리되어 있고, 같은 포트에 Prisma 어댑터와 in-memory 어댑터가 각각 붙는다. 그래서 현재 360개 테스트가 DB 없이 돈다.

## 모듈 지도

2026-09-28 기준 `src/` 14개 모듈, 약 7,700줄.

| 모듈 | 규모 | 역할 | 성격 |
| --- | ---: | --- | --- |
| `domain/` | 86줄 | 레코드 타입, 기본 설정값 | 순수 (`time/`만 의존) |
| `time/` | 192줄 | 사용자 로컬 날짜/시각 ↔ UTC 변환 | 순수 |
| `config/` | 46줄 | 환경변수 로드·검증 | 순수 |
| `scheduler/` | 763줄 | 일일 노출 계획 수립 | 순수 로직 + 포트 + 어댑터 |
| `carryover/` | 217줄 | carryover·backlog·약한 답변 우선순위 | 순수 로직 + 포트 |
| `exposure/` | 784줄 | 배치 발송, 노출 콜백 | 순수 로직 + 포트 + 어댑터 |
| `review/` | 1,483줄 | Review 세션 상태기계 | 순수 로직 + 포트 + 어댑터 |
| `repositories/` | 1,094줄 | user·vocabulary 포트와 어댑터 | 포트 + 어댑터 |
| `bot/` | 740줄 | grammY 라우팅, 명령 처리, 메시지 문구 | 어댑터 (Telegram) |
| `telegram/` | 81줄 | 발송 래퍼 | 어댑터 |
| `prisma/` | 5줄 | PrismaClient 생성 | 어댑터 |
| `jobs/` | 507줄 | 수동 실행 진입점, preflight | 조립 |
| `pilot/` | 400줄 | 7일 시뮬레이션·준비도 지표 | 검증 도구 (제품 런타임 아님) |
| `admin/` | 958줄 | allowlist 포트·어댑터, admin HTTP 서버·UI·모니터링 | 별도 프로세스 (봇과 분리) |

## 의존 방향

```text
       ┌──────────────── 진입점 ────────────────┐
       │  main.ts (봇 폴링)   jobs/*.ts (수동)   │
       └──────────────┬─────────────────────────┘
                      │ 조립 (app.ts)
        ┌─────────────▼──────────────┐
        │  어댑터                     │
        │  bot/ telegram/            │  ← Telegram 쪽
        │  prisma-*-repository.ts    │  ← PostgreSQL 쪽
        └─────────────┬──────────────┘
                      │ 포트 인터페이스만 참조
        ┌─────────────▼──────────────┐
        │  순수 로직                  │
        │  planner.ts                │
        │  priority-selector.ts      │
        │  review-service.ts         │
        │  callback-handler.ts       │
        └─────────────┬──────────────┘
                      │
        ┌─────────────▼──────────────┐
        │  domain/ time/ (의존 없음)  │
        └────────────────────────────┘
```

규칙: 화살표는 위에서 아래로만 흐른다. 순수 로직은 Prisma나 grammY를 import하지 않는다.

확인된 사실: `src/domain/`은 `time/`만 import한다. `@prisma/client`를 직접 import하는 파일은 어댑터와 `jobs/preflight.ts`, `scheduler/daily-planner-runner.ts` 뿐이다.

## 포트-어댑터 3종 세트

기능마다 같은 패턴이 반복된다.

```text
scheduler/planner-repository.ts            ← 포트 (인터페이스)
scheduler/prisma-planner-repository.ts     ← 운영 어댑터
scheduler/in-memory-planner-repository.ts  ← 테스트 어댑터
```

같은 구조가 `exposure/sender-repository.ts`, `review/review-repository.ts`,
`repositories/user-repository.ts`, `repositories/vocabulary-repository.ts`,
`carryover/`에도 있다.

포트는 의도적으로 좁다. 예:

```ts
// scheduler/planner-repository.ts — 메서드 1개
export type ExposurePlannerRepository = {
  persistExposurePlan(plan: ExposurePlan): Promise<PersistExposurePlanResult>;
};

// exposure/sender-repository.ts — 메서드 3개
export type ExposureSenderRepository = {
  claimNextDueBatch(now: Date, lockOwner: string): Promise<SendableExposureBatch | null>;
  markBatchSent(record: ExposureSendSuccessRecord): Promise<boolean>;
  markBatchFailed(record: ExposureSendFailureRecord): Promise<boolean>;
};
```

`markBatchSent`/`markBatchFailed`가 `boolean`을 반환하는 이유: 기록 실패를 호출자가
반드시 인지해야 한다(아래 불변식 참조).

## 예외 1건 (정직하게 기록)

`scheduler/daily-planner-runner.ts`는 포트와 `PrismaClient`를 **둘 다** 받는다.

```ts
export type DailyPlannerRunnerDependencies = {
  prisma: PrismaClient;              // 계획 대상 사용자/프로필 조회용
  repository: ExposurePlannerRepository;  // 계획 저장용
  now: () => Date;
};
```

쓰기는 포트로 추상화됐지만 읽기(계획 대상 사용자·프로필 목록)는 Prisma를 직접 쓴다.
다중 프로필 조인 질의를 포트로 옮기지 않은 실용적 타협이며, 순수 계획 로직
(`planner.ts`의 `planExposureBatches`)은 여전히 DB를 모른다.

## 런타임 진입점

| 진입점 | 명령 | 하는 일 | 발송 여부 |
| --- | --- | --- | --- |
| `main.ts` | `npm run bot:poll` | Telegram 롱폴링 (명령·콜백) | 자동 발송 없음 |
| `jobs/plan-once.ts` | `npm run plan:once` | 계획만 수립 | 없음 |
| `jobs/send-once.ts` | `npm run send:once` | 만기 배치 발송 | **발송함** |
| `jobs/exposure-once.ts` | `npm run exposure:once` | 계획 + 발송 | **발송함** |
| `jobs/preflight.ts` | `npm run preflight` | DB·마이그레이션·환경 점검 | 없음 |
| `jobs/pilot-coordinate-once.ts` | `npm run pilot:coordinate` | 파일럿 코디네이터 1회 | **발송함** |
| `admin/main.ts` | `npm run admin:serve` | admin 웹 페이지 (allowlist 관리·모니터링) | 없음 |

`app.ts`의 `createApp()`이 모든 의존성을 조립한다. 중요: `createApp()`은 planner와
sender 객체를 **생성만** 하고 호출하지 않는다. 봇 프로세스는 스케줄러 루프를 갖지
않으므로, 폴링만 켜도 자동 발송은 일어나지 않는다.

## 안전 불변식

코드가 지키도록 설계된 규칙이며, 변경 시 반드시 유지해야 한다.

1. **발송은 원자적 claim으로만.** `claimNextDueBatch`가 상태 전이로 배치를 선점한다.
   스케줄러 트리거가 중복 방지를 보장한다고 가정하지 않는다.
2. **기록되지 않은 결과는 중단 사유.** `markBatchSent`/`markBatchFailed`가 false면
   `sent_unrecorded`/`failed_unrecorded`로 취급해 실행을 멈춘다.
3. **자동 재시도 없음.** 실패는 `attempt_count`·`last_error`로 남기고 운영자가 판단한다.
4. **Review는 fail-closed.** 소스 카드 교체(`edit_only`)가 실패하면 재시도 알림만 내고,
   의미가 보이는 아래쪽에 새 메시지를 만들지 않는다.
5. **콜백은 소유자 범위.** 노출/Review 콜백은 배치를 소유한 Telegram 사용자에게만 동작한다.
6. **Review 상태는 DB에.** 메모리 세션 없음.
7. **시간 경계.** `scheduled_for`는 UTC, `learning_date`는 사용자 로컬 달력 날짜.
8. **응답 시간은 Review 안에서만** 측정한다.

## 무언가를 추가할 때 어디를 고치나

| 작업 | 수정 위치 |
| --- | --- |
| 새 Telegram 명령 | `bot/command-service.ts` + `bot/grammy-bot.ts` 라우팅 + `bot/messages.ts` 문구 |
| 메시지 문구 변경 | `bot/messages.ts`, `exposure/message.ts`, `review/messages.ts`, `carryover/messages.ts` |
| 계획 정책 변경 | `scheduler/planner.ts` (순수 함수) |
| 우선순위 규칙 변경 | `carryover/priority-selector.ts` (순수 함수) |
| Review 흐름 변경 | `review/review-service.ts` + `review/review-types.ts` |
| 콜백 동작 변경 | `exposure/callback-handler.ts`, `review/callback-handler.ts` |
| 새 저장 데이터 | `prisma/schema.prisma` + 마이그레이션 + 해당 포트/어댑터 양쪽 |
| 새 환경변수 | `config/env.ts` + `.env.example` |

순수 함수를 고칠 때는 DB 없이 테스트가 가능하다. 포트를 넓힐 때는 Prisma 어댑터와
in-memory 어댑터를 **둘 다** 갱신해야 한다(안 하면 타입 오류로 잡힌다).

## 테스트 전략

`tests/`는 `src/` 모듈 구조를 그대로 따른다. 현재 360개 테스트가 실제 PostgreSQL·Telegram
없이 도는 이유는 in-memory 어댑터와 순수 함수 분리 덕분이다.

`tests/repositories/prisma-*.test.ts`처럼 이름에 prisma가 있는 테스트도 실제 DB에
붙지 않고 질의 구성·계약을 검증한다.

따라서 자동 테스트가 증명하지 **못하는** 것: 실제 Telegram 전달, 실제 마이그레이션
적용, 사용자 눈에 보이는 카드 모양. 그것이 별도 런타임 증거 절차가 존재하는 이유다.

## 알려진 구조적 부채

- `pilot/simulation.ts`(400줄)는 제품 런타임이 아니라 준비도 판정 도구다. 여기의
  `mvpReady` boolean과 임계값(예: Review 시작률 0.5)은 **런타임 동작에 영향이 없다**.
  판정 기준과 제품 코드가 한 `src/` 트리에 섞여 있어 오해를 부른다.
- `daily-planner-runner.ts`의 Prisma 직접 읽기(위 "예외 1건").
- 운영용 상시 문서 다수가 과거 작업 번호(`m21-`, `m34-`, `m44-`)를 파일명에 갖고 있어
  최신성을 오해하게 만든다. [문서 구조 리뷰](./documentation-structure-review-2026-09-28.md) 참조.

## 접근 제어

2026-09-28부터 allowlist가 구현되어 있다. 실효 allowlist는 **env ∪ DB의 합집합**이다.

- **env (`ALLOWED_TELEGRAM_USER_IDS`)**: break-glass 부트스트랩. 항상 허용되고 DB에
  저장되지 않으며 admin 페이지에서 삭제할 수 없다. 스스로 잠기는 사고를 막는 장치다.
- **DB (`allowed_telegram_users` 테이블)**: admin 페이지에서 런타임에 추가/삭제한다.
  봇은 5초 TTL 캐시로 갱신하므로 재시작 없이 반영된다.
- **둘 다 비어 있으면**: 기존 개방 동작을 유지하고 부팅 시 경고를 1회 출력한다.
  즉 **설정하지 않으면 여전히 누구나 사용할 수 있다.**

게이트는 `bot/grammy-bot.ts`의 `EffectiveAllowlist` 한 곳에 있고, 명령
(`bot.on("message")` 미들웨어, command 핸들러보다 먼저 등록)과 콜백
(`callback_query:data` 최상단) 양쪽에 적용된다. 차단 시 어떤 repository·service도
호출되지 않는다.

fail-safe 규칙: DB 읽기가 실패하면 마지막 성공 스냅샷을 유지한다. **한 번도 성공하지
못했다면 제한된 상태로 간주**한다(빈 캐시는 "제한 없음"이 아니라 "알 수 없음"이므로,
DB 장애 중 전원 허용으로 열리지 않는다). 이 경우 복구 경로는 env break-glass다.

관리 방법은 [Admin 페이지](./admin-page.md) 참조.

## 참고

- [Technical Architecture](../Projects/Telegram%20SRS%20Bot/Technical%20Architecture.md) — 스택 선택 근거
- [System Flow and Architecture](./system-flow-and-architecture.md) — 런타임 흐름도
- [Database Schema](../Projects/Telegram%20SRS%20Bot/Database%20Schema.md) — 테이블 정의
- [문서 구조 리뷰](./documentation-structure-review-2026-09-28.md)
