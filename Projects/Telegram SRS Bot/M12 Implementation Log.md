# M12 Implementation Log

Status: in-progress

## 2026-06-12

Review callback wiring 작업을 시작했다.

## 목표

Telegram review 버튼 callback을 DB-backed `ReviewService`에 연결해서 hint, answer, exit 흐름이 실제 bot UX에서 동작하게 한다.

## 완료한 작업

- pure `handleReviewCallback` 작성
- `rv:h`, `rv:a`, `rv:e` callback dispatch 구현
- review question/summary/stale message formatting 연결
- grammY bot callback handler 연결
- app composition에서 `createBot`에 `reviewService` 주입
- malformed `rv:` callback stale 처리
- answer callback에서 Telegram message date가 없으면 저장하지 않도록 처리
- message edit 실패 fallback 처리
- callback handler unit test 작성
- 멀티에이전트 검토로 questionSentAt, UX, edit failure policy 확인

## 생성/수정한 주요 파일

- `src/review/callback-handler.ts`
- `tests/review/callback-handler.test.ts`
- `src/bot/grammy-bot.ts`
- `src/app.ts`
- `Projects/Telegram SRS Bot/MVP Milestones.md`

## 구현 기준

- pure handler는 grammY를 import하지 않는다.
- bot layer는 callback query를 answer하고, 기존 message를 edit한다.
- terminal/stale state는 reply markup 없이 message text만 남긴다.
- answer response time 기준은 callback 원본 Telegram message date다.
- message date가 없으면 answer를 저장하지 않는다.
- non-review callback은 unhandled로 남겨 future exposure callback handler가 처리할 수 있게 한다.
- malformed review namespace는 stale 안내로 처리한다.

## 아직 검증하지 못한 것

현재 로컬 환경에서 `node`와 `npm`이 PATH에 없다.
따라서 아래 명령은 아직 실행하지 못했다.

- `npm run prisma:generate`
- `npm run build`
- `npm test`
- `npm run prisma:migrate`
- Telegram sandbox callback smoke

## 다음 작업

1. Prisma generate/build/test/migrate를 실행한다.
2. Telegram sandbox에서 review callback smoke를 진행한다.
3. Exposure `ex:r:<batchId>` callback을 review session start로 연결한다.
4. Review 결과를 carryover priority source에 연결한다.
