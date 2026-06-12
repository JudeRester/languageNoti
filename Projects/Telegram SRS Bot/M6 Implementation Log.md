# M6 Implementation Log

Status: in-progress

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
- 허용 시간 외 발송 0건
- Max pings/day 초과 0건
- 중복 발송 0건
- 3일 연속 active backlog 증가 없음
- 최종 backlog <= 초기 backlog + daily target
- 최대 backlog <= daily target * 2

## 멀티에이전트 검토 반영

- Simulation reviewer 피드백: events, violations, backlog 안정성 수치 기준, safety metric을 반영했다.
- Runbook reviewer 피드백: 환경 변수 검증, clean/dirty DB 리허설, 운영 로그 필드, 장애 복구 체크, 파일럿 사용자 안내를 반영했다.

## 아직 검증하지 못한 것

현재 로컬 환경에서 `node`와 `npm`이 PATH에 없다.
따라서 아래 명령은 아직 실행하지 못했다.

- `npm install`
- `npm run build`
- `npm test`

대신 `git diff --check`로 whitespace 수준의 정적 검사는 수행했다.

## MVP 완료에 아직 부족한 증거

- 실제 TypeScript build 결과
- 실제 test 결과
- Prisma migration 결과
- Telegram sandbox 수동 검증
- 실제 DB adapter 검증
- 7일 파일럿 실제 운영 로그

## 다음 작업

1. Node.js/npm 런타임을 사용할 수 있게 한다.
2. M0~M6 테스트를 실행한다.
3. Prisma adapter를 구현한다.
4. Telegram sandbox에서 end-to-end smoke를 진행한다.
