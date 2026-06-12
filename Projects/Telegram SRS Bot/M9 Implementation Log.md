# M9 Implementation Log

Status: in-progress

## 2026-06-12

Sender persistence 작업을 시작했다.

## 목표

DB에 저장된 due exposure batch를 원자적으로 claim하고, Telegram 발송 결과를 DB 상태와 이벤트로 기록한다.

## 완료한 작업

- `PrismaExposureSenderRepository` 작성
- raw SQL 기반 `claimNextDueBatch` 작성
- `markBatchSent` transaction 작성
- `markBatchFailed` guarded update 작성
- app composition에 `exposureSender` 연결
- `ExposureBatch.scheduledLocalTime` schema 추가
- fake Prisma delegate 기반 sender adapter test 작성
- 멀티에이전트 검토로 locking/transaction/test strategy 확인

## 생성/수정한 주요 파일

- `src/exposure/prisma-sender-repository.ts`
- `tests/exposure/prisma-sender-repository.test.ts`
- `src/app.ts`
- `prisma/schema.prisma`
- `Projects/Telegram SRS Bot/MVP Milestones.md`
- `Projects/Telegram SRS Bot/Database Schema.md`

## 구현 기준

- `claimNextDueBatch`는 `FOR UPDATE SKIP LOCKED`를 사용한다.
- claim 대상은 `scheduled`, due, active user batch로 제한한다.
- claim 시 `status=sending`, `lockedAt`, `lockOwner`, `attemptCount + 1`을 기록한다.
- `markBatchSent`는 먼저 `id + status=sending + lockOwner` 조건으로 update한다.
- sent 기록 후 `ExposureBatchItem`을 ordered list로 읽고 `ExposureEvent`를 생성한다.
- sent 기록 후 vocabulary `lastExposedAt`과 `exposureCount`를 갱신한다.
- sent 기록 후 `DailyLearningState.exposedCount`를 증가시킨다.
- failed 기록은 batch-level terminal failure로 두고 `lastError`에 reason/error/retry metadata를 남긴다.

## 알려진 리스크

- Telegram API 성공 후 `markBatchSent` 전에 프로세스가 죽으면 실제 메시지는 갔지만 DB는 `sending`에 남을 수 있다.
- stale `sending` lock 회수 정책은 아직 없다.
- retry scheduling은 아직 없고, `retryAfterSeconds`는 `lastError`에만 기록한다.
- raw SQL enum cast는 실제 PostgreSQL migration/build에서 확인해야 한다.

## 아직 검증하지 못한 것

현재 로컬 환경에서 `node`와 `npm`이 PATH에 없다.
따라서 아래 명령은 아직 실행하지 못했다.

- `npm run prisma:generate`
- `npm run build`
- `npm test`
- `npm run prisma:migrate`

## 다음 작업

1. Prisma generate/build/test/migrate를 실행한다.
2. 실제 DB에서 concurrent claim integration test를 추가한다.
3. stale sending lock recovery 정책을 결정한다.
4. scheduler runner 또는 dev command로 planner -> sender smoke path를 연결한다.
