# M0 Implementation Log

Status: in-progress

## 2026-06-12

M0 Foundation 작업을 시작했다.

## 완료한 작업

- Node.js + TypeScript 프로젝트 스캐폴딩 파일 작성
- Prisma schema contract 초안 작성
- env validation helper 작성
- timezone/local date helper 작성
- Telegram send wrapper 작성
- M0 검증용 test skeleton 작성
- 로컬 runbook 작성

## 생성한 주요 파일

- `package.json`
- `tsconfig.json`
- `.env.example`
- `.gitignore`
- `prisma/schema.prisma`
- `src/config/env.ts`
- `src/time/local-date.ts`
- `src/telegram/send-wrapper.ts`
- `src/main.ts`
- `tests/config/env.test.ts`
- `tests/time/local-date.test.ts`
- `tests/telegram/send-wrapper.test.ts`
- `docs/m0-local-runbook.md`

## 반영한 검증 리뷰

### Schema Contract

- 필수 모델 8개를 Prisma schema에 반영했다.
- `UserStatus`, `VocabularyStatus`, `BatchStatus`, `BatchSizeMode`, `ExposureEventStatus`, `ExposureEventSource`, `ReviewSessionStatus`, `ReviewResult` enum을 정의했다.
- 핵심 unique/index를 반영했다.
- `learningDate`는 PostgreSQL `date`로 둔다.
- 운영 timestamp는 `timestamptz`로 둔다.
- Telegram user id는 TypeScript ergonomics를 위해 string으로 저장한다.

### Time Helper

- `isValidTimezone`
- `getLocalDate`
- `getLocalTimeParts`
- `validateAllowedWindow`
- `isWithinAllowedWindow`
- `localDateTimeToUtc`
- `minutesBetweenUtc`
- `calculateMaxSlotsInWindow`
- `buildBatchIdempotencyKey`

v0.1에서는 `09:00~21:00` 같은 같은 날 window만 지원한다.
allowed window start는 inclusive, end는 exclusive로 처리한다.

## 아직 검증하지 못한 것

현재 로컬 환경에서 `node`와 `npm`이 PATH에 없다.
따라서 아래 명령은 아직 실행하지 못했다.

- `npm install`
- `npm run build`
- `npm test`
- `npm run prisma:generate`
- `npm run prisma:migrate`

## 다음 작업

1. Node.js/npm 런타임을 사용할 수 있게 한다.
2. `npm install`을 실행한다.
3. `npm run build`와 `npm test`를 실행한다.
4. PostgreSQL 연결 후 Prisma migration을 검증한다.
5. M1 command loop로 넘어간다.
