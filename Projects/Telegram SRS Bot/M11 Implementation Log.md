# M11 Implementation Log

Status: in-progress

## 2026-06-12

Review persistence 작업을 시작했다.

## 목표

선택적 Review 세션을 in-memory가 아니라 Prisma/PostgreSQL에 저장해 restart 이후에도 session item, hint state, first interaction, answer 기록을 복원할 수 있게 한다.

## 완료한 작업

- `ReviewSessionItem` Prisma model 추가
- `ReviewSession`, `VocabularyItem`, `User` relation 갱신
- `PrismaReviewRepository` 작성
- app composition에 `reviewRepository`, `reviewService` 연결
- fake Prisma delegate 기반 review adapter test 작성
- Database Schema 문서 갱신
- 멀티에이전트 검토로 schema와 adapter contract 확인

## 생성/수정한 주요 파일

- `prisma/schema.prisma`
- `src/review/prisma-review-repository.ts`
- `tests/review/prisma-review-repository.test.ts`
- `src/app.ts`
- `Projects/Telegram SRS Bot/Database Schema.md`
- `Projects/Telegram SRS Bot/MVP Milestones.md`

## Schema 결정

Review 문항 목록과 힌트/첫 상호작용 상태는 `ReviewAnswer`가 아니라 `review_session_items`에 저장한다.

이유:

- 힌트는 답변 전에 발생할 수 있다.
- 첫 상호작용은 답변 클릭이 아니라 힌트 클릭일 수 있다.
- abandoned/expired session은 상호작용한 item이 있어도 answer가 없을 수 있다.
- placeholder answer row는 answered count와 analytics 의미를 흐린다.

## 구현 기준

- session create와 item create는 nested create로 묶는다.
- `getSession`은 ordered item snapshot을 복원한다.
- `markHintUsed`는 active/current sequence guard를 통과해야 한다.
- `firstInteractionAt`은 null일 때만 기록한다.
- `saveAnswer`는 active/current sequence guard를 통과해야 한다.
- duplicate answer는 `P2002` 후 기존 answer가 실제로 있을 때만 duplicate로 반환한다.
- answer 저장 시 vocabulary `lastReviewedAt`, `reviewCount`, weak result의 `mistakeCount`를 갱신한다.

## 아직 검증하지 못한 것

현재 로컬 환경에서 `node`와 `npm`이 PATH에 없다.
따라서 아래 명령은 아직 실행하지 못했다.

- `npm run prisma:generate`
- `npm run build`
- `npm test`
- `npm run prisma:migrate`

## 다음 작업

1. Prisma generate/build/test/migrate를 실행한다.
2. Telegram review callback handler를 Prisma-backed `reviewService`에 연결한다.
3. Review session item integration test를 실제 DB에서 추가한다.
4. Review 결과를 carryover priority source에 연결한다.
