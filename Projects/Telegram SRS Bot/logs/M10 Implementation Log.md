# M10 Implementation Log

Status: in-progress

## 2026-06-12

Run once execution loop 작업을 시작했다.

## 목표

cron을 붙이기 전에 명시적 명령 한 번으로 planner와 sender를 이어 실행할 수 있게 한다.

```text
active users/vocabulary -> planExposureBatches -> persist batches/items -> claim due batch -> Telegram send -> sent/failed DB record
```

## 완료한 작업

- `DailyExposurePlannerRunner` 작성
- `ExposureSenderRunner` 작성
- `plan:once` job 작성
- `send:once` job 작성
- `exposure:once` job 작성
- app composition에 `dailyPlanner`, `senderRunner` 연결
- package scripts 추가
- runner unit test 작성
- M10 run once runbook 작성
- 멀티에이전트 검토로 M10 scope와 test strategy 확인

## 생성/수정한 주요 파일

- `src/scheduler/daily-planner-runner.ts`
- `src/exposure/sender-runner.ts`
- `src/jobs/plan-once.ts`
- `src/jobs/send-once.ts`
- `src/jobs/exposure-once.ts`
- `tests/scheduler/daily-planner-runner.test.ts`
- `tests/exposure/sender-runner.test.ts`
- `docs/m10-run-once-runbook.md`
- `src/app.ts`
- `package.json`

## 구현 기준

- M10은 cron이 아니라 run-once execution slice다.
- planner runner는 active user만 조회한다.
- planner runner는 active vocabulary만 계획 대상으로 삼는다.
- learning date는 user timezone 기준으로 계산한다.
- sender runner는 `maxBatches` 안에서 due batch를 drain한다.
- `exposure:once`는 plan once 후 send runner를 실행한다.

## 알려진 리스크

- carryover/backlog source는 아직 runner input에 반영하지 않았다.
- failed batch retry/stale sending lock recovery는 아직 없다.
- cron/recurring scheduler는 아직 붙이지 않았다.
- `exposure:once`는 외부 스케줄러나 수동 실행용이다.

## 아직 검증하지 못한 것

현재 로컬 환경에서 `node`와 `npm`이 PATH에 없다.
따라서 아래 명령은 아직 실행하지 못했다.

- `npm run prisma:generate`
- `npm run build`
- `npm test`
- `npm run prisma:migrate`
- `npm run exposure:once`

## 다음 작업

1. Prisma generate/build/test/migrate를 실행한다.
2. `exposure:once`를 실제 DB와 Telegram sandbox에서 smoke test한다.
3. stale sending lock recovery 정책을 결정한다.
4. cron 또는 외부 scheduler 연결 방식을 결정한다.
