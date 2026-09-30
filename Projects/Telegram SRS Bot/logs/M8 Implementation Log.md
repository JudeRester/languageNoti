# M8 Implementation Log

Status: in-progress

## 2026-06-12

Planner persistence 작업을 시작했다.

## 목표

Planner가 만든 exposure batch와 batch 안의 단어 목록을 Prisma/PostgreSQL에 저장해서 sender가 DB에서 메시지 내용을 복원할 수 있게 한다.

## 완료한 작업

- `ExposureBatchItem` Prisma model 추가
- `ExposureBatch`, `VocabularyItem`, `User` relation 갱신
- `PrismaExposurePlannerRepository` 작성
- app composition에 `exposurePlanner` 연결
- fake Prisma delegate 기반 planner adapter test 작성
- Database Schema 문서 갱신
- 멀티에이전트 검토로 `ExposureBatchItem` 설계 확인

## 생성/수정한 주요 파일

- `prisma/schema.prisma`
- `src/scheduler/prisma-planner-repository.ts`
- `src/app.ts`
- `tests/scheduler/prisma-planner-repository.test.ts`
- `Projects/Telegram SRS Bot/Database Schema.md`
- `Projects/Telegram SRS Bot/MVP Milestones.md`

## Schema 결정

계획된 단어 목록은 `ExposureEvent`나 JSON field가 아니라 `exposure_batch_items` 테이블에 저장한다.

이유:

- `ExposureEvent`는 실제 발송/실패/스킵 이벤트 기록으로 남긴다.
- JSON field는 sender message 복원은 쉽지만 carryover, per-item counter, duplicate check, join/query가 약하다.
- 별도 item table은 planner intent와 delivery fact를 분리하고, sender가 ordered item list를 안정적으로 읽게 한다.

## 구현 기준

- batch create와 nested item create는 batch 단위로 atomic하게 처리한다.
- `ExposureBatch.idempotencyKey` unique conflict는 기존 batch가 실제로 있을 때만 skip으로 처리한다.
- item은 `sequence`, `vocabularyItemId`, `source`, `termSnapshot`, `meaningSnapshot`을 가진다.
- `createdBatches`는 기존 repository contract대로 domain `PlannedExposureBatch[]`를 반환한다.

## 아직 검증하지 못한 것

현재 로컬 환경에서 `node`와 `npm`이 PATH에 없다.
따라서 아래 명령은 아직 실행하지 못했다.

- `npm run prisma:generate`
- `npm run build`
- `npm test`
- `npm run prisma:migrate`

## 다음 작업

1. Prisma generate/build/test/migrate를 실행한다.
2. 실제 DB integration test를 추가한다.
3. Sender Prisma adapter에서 `ExposureBatchItem`을 ordered item list로 로드한다.
4. `markBatchSent`에서 `ExposureEvent` 생성과 vocabulary exposure counter 갱신을 transaction으로 묶는다.
