# M6 Implementation Log

Status: post-pilot `revise`; M6 incomplete

## 2026-09-03 Closure

- 2026-08-27 through 2026-09-02: active dates 7/7, delivery 26/26 batches, safety violations 0.
- Opened items: 66/84; Review starts: 4/26 batches (15.4%); Review answers: 12/12.
- Carryover and backlog stayed zero.
- The historical Review-start gate of 50% was not met on the per-batch measure (4/26 = 15.4%) and has not been formally superseded. The gate's denominator is itself unresolved (per-batch vs per-day); it gates only the simulation `mvpReady` boolean and has no runtime effect. See [M6 Remaining Work Context](../../../docs/m6-remaining-work-context-2026-09-28.md) item 4.
- Final feedback: acceptable overall, pressure 1/5, three pings/day preferred, disappearing read-only card disliked, and Review left source meanings visible above the recall prompt.
- Decision: `revise`; technical continuity passed, M6 product acceptance remains incomplete.
- See [Pilot Run Closure — 2026-08-27](../../../docs/pilot-run-closure-2026-08-27.md).

## 2026-06-12

M6 Pilot Readiness 작업을 시작했다.

## 완료한 작업

- 7-day pilot simulation skeleton 작성
- pilot metric 계산 작성
- simulation description formatter 작성
- M6 simulation test skeleton 작성
- pilot runbook 작성
- readiness violation reporting 추가
- 운영 로그/복구 체크리스트 추가
- 파일럿 사용자 안내 문구 추가
- 기술 스택 채택 근거를 Decision Log에 기록

## 생성한 주요 파일

- `src/pilot/simulation.ts`
- `tests/pilot/simulation.test.ts`
- `docs/m6-pilot-runbook.md`
- `Projects/Telegram SRS Bot/Decision Log.md`
- `Projects/Telegram SRS Bot/Technical Architecture.md`

## Metric

- Daily Exposure Delivery Rate
- Exposure Completion Proxy
- Review Start Rate
- Review Answer Completion Rate
- Carryover Stability
- Active Days
- Allowed-window Violations
- Max-pings/day Violations
- Duplicate-send Violations
- MVP Ready by Simulation Gate

## M6 Gate 기준

- Daily exposure delivery rate >= 95%
- Active days >= 5
- Review start rate >= 50%
  - 주의: 이 게이트는 분모를 정의하지 않는다. Event Tracking Spec와 `src/pilot/simulation.ts`는 날짜 기준(Review한 날/전체 날)으로, `docs/m20-pilot-readiness-gate.md`는 배치 기준(sessions/sent batches)으로 정의한다. 보고된 4/26 = 15.4%는 배치 기준이다. 이 50%는 `simulation.ts`의 `mvpReady` boolean만 결정하는 성공 판정 기준이며, 런타임 봇 동작에는 영향이 없다. 분모 확정은 [M6 남은 작업 컨텍스트](../../../docs/m6-remaining-work-context-2026-09-28.ko.md) 항목 4에서.
- 허용 시간 외 발송 0건
- Max pings/day 초과 0건
- 중복 발송 0건
- 3일 연속 active backlog 증가 없음
- 최종 backlog <= 초기 backlog + daily target
- 최대 backlog <= daily target * 2

## 멀티에이전트 검토 반영

- Simulation reviewer 피드백: events, violations, backlog 안정성 수치 기준, safety metric을 반영했다.
- Runbook reviewer 피드백: 환경 변수 검증, clean/dirty DB 리허설, 운영 로그 필드, 장애 복구 체크, 파일럿 사용자 안내를 반영했다.

## 2026-06-12 당시 아직 검증하지 못한 것

현재 로컬 환경에서 `node`와 `npm`이 PATH에 없다.
따라서 아래 명령은 아직 실행하지 못했다.

- `npm install`
- `npm run build`
- `npm test`

대신 `git diff --check`로 whitespace 수준의 정적 검사는 수행했다.

## 2026-06-12 당시 MVP 완료에 부족했던 증거

- 실제 TypeScript build 결과
- 실제 test 결과
- Prisma migration 결과
- Telegram sandbox 수동 검증
- 실제 DB adapter 검증
- 7일 파일럿 실제 운영 로그

## 다음 작업

1. 읽기만 카드 유지 수정과 Review 소스 카드 교체는 코드 완료·자동검증(2026-09-28, build clean, 186/186)이며, 실제 Telegram 클라이언트에서 사용자 수용만 남았다.
2. Review 시작률 게이트를 유지·변경·대체할지 근거와 함께 결정한다. 먼저 분모(배치 vs 날짜)를 확정해야 한다.
3. 구체적인 문장으로 선택적 Review 흐름의 이해 여부를 다시 확인한다.
4. DB 삭제는 완료됐으며, ignored evidence 전체 삭제 범위를 명시적으로 승인받는다.
5. 새 파일럿이 필요하면 별도 날짜 경계와 M20/M33 승인을 작성한다.
