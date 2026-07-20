# Agent Work Plan

Status: active

## 목적

MVP 구현을 멀티에이전트로 진행할 때 작업 충돌을 줄이고, 각 산출물이 전체 목표에 맞는지 상호 검증한다.

## 역할

### Main Integrator

책임:

- 전체 목표 유지
- 마일스톤 순서 결정
- 변경사항 통합
- 최종 검증
- git commit 관리

### Architecture Worker

책임:

- Prisma schema
- DB constraint
- timezone/date helper
- idempotency 패턴

소유 영역:

- prisma/
- src/db/
- src/time/
- src/jobs/

### Bot UX Worker

책임:

- grammY command handler
- Telegram callback handler
- 사용자 메시지 문구
- inline keyboard UX

소유 영역:

- src/bot/
- src/messages/

### Scheduler Worker

책임:

- schedule planner
- exposure batch 생성
- due batch sender
- retry/failure 기록

소유 영역:

- src/scheduler/
- src/exposure/

### Review Worker

책임:

- review session lifecycle
- response time
- duplicate callback handling
- answer persistence

소유 영역:

- src/review/

### Verification Agent

책임:

- 테스트 갭 확인
- 수동 검증 절차 확인
- regression checklist 유지
- MVP 완료 증거 점검

소유 영역:

- tests/
- docs/checklists/
- Projects/Telegram SRS Bot/Verification Gates.md

## 병렬화 전략

### 다국어·코퍼스 decision cell

제품 의미, DB, 학습 알고리즘, 라이선스, 운영이 함께 바뀌는 작업은 구현 전에 다음 역할을 읽기 전용으로 병렬 실행한다.

- Product/UX reviewer
- Data architect
- Corpus/license governor
- Learning-science reviewer
- Operations/red-team reviewer

Main Integrator는 합의와 충돌을 통합하고, 제품 책임자의 선택이 필요한 항목을 decision register로 만든다. 승인 전에는 공통 schema나 제품 기능을 구현하지 않는다.

전체 회의 결과와 현재 결정 대기 항목은 [2026-07-20 다국어 학습·코퍼스 멀티 에이전트 회의록](../../docs/multilingual-learning-policy-meeting-2026-07-20.md)에 기록한다.

### 실행 원칙

- decision phase에서는 역할별 검토를 병렬화하고 파일 변경은 Main Integrator만 수행한다.
- implementation phase에서는 서로 겹치지 않는 파일 소유권을 배정한 뒤 병렬화한다.
- schema·migration은 단일 owner가 먼저 확정한다.
- 공통 문서, decision log, migration 파일은 여러 agent가 동시에 수정하지 않는다.
- 각 agent는 evidence, 결론, 반대 의견, 권장안, owner decision, 변경 파일, 검증 결과를 보고한다.
- routine 변경은 필요한 worker와 verification agent만 사용한다. 전체 decision cell은 교차 정책 변경에만 사용한다.

### 병렬 가능

- UX message templates 작성
- Prisma schema 리뷰
- timezone helper 테스트 설계
- bot command skeleton
- scheduler dry-run 설계
- verification checklist 작성

### 순차 필요

- Prisma schema 확정 전 implementation 의존 작업
- exposure_batches 모델 확정 전 scheduler sender
- review_sessions 모델 확정 전 callback 처리
- event schema 확정 전 metric query

## Worker에게 줄 수 있는 독립 작업

### W1. Prisma Schema Draft

목표:

문서의 DB schema를 Prisma 모델로 옮기고 constraint를 반영한다.

완료 보고:

- 변경 파일
- 생성한 모델
- unique/index 목록
- migration 실행 여부

주의:

- schema contract는 모든 worker의 기반이다.
- 다른 worker와 동시에 같은 Prisma 모델을 수정하지 않는다.

### W2. Time Helper and Tests

목표:

IANA timezone 기준 local date, allowed window, UTC scheduled_for 계산 helper를 만든다.

완료 보고:

- 날짜 경계 테스트
- 자정 넘는 window 거부 테스트

### W3. Bot Command Skeleton

목표:

grammY 기반 /start, /add, /list, /today skeleton을 만든다.

완료 보고:

- 명령어 목록
- 사용자 메시지 예시
- DB 의존성 mock 여부

### W4. Schedule Planner Dry Run

목표:

사용자 설정과 단어 목록을 받아 exposure batch 계획을 만드는 dry-run planner를 만든다.

완료 보고:

- N/day 10, max pings 2 예시 결과
- 중복 생성 방지 방식

### W5. Exposure Message Template

목표:

UX Message Guide 기준으로 Exposure와 /today 메시지를 템플릿화한다.

완료 보고:

- 메시지 예시
- 금지 표현 사용 여부

### W6. Review Session Skeleton

목표:

review session 상태 전이와 callback payload 규칙을 구현 또는 문서화한다.

완료 보고:

- callback data 형식
- 중복 클릭 대응
- 만료 세션 대응

### W7. Verification Gates

목표:

각 milestone별 완료 증거와 로컬 검증 순서를 문서화한다.

완료 보고:

- 마일스톤별 테스트
- 수동 검증
- MVP 완료 audit checklist

### W8. Carryover Simulation Table

목표:

예시 데이터로 carryover/backlog cap rule이 폭주하지 않는지 검증표를 만든다.

완료 보고:

- N/day 10, 7일 예시
- 목표 미달일 때 다음 계획 반영
- backlog 분리 기준

### W9. Pilot Metrics and Admin Notes

목표:

7일 파일럿에서 볼 metric과 간단한 운영 확인 항목을 정리한다.

완료 보고:

- Daily Exposure Delivery Rate 계산 방식
- Review Start Rate 계산 방식
- Carryover Stability 계산 방식
- 관리자 확인 명령 후보

## 통합 체크리스트

각 worker 결과 통합 전 확인:

- 변경 파일이 소유 영역을 넘지 않았는가?
- user-facing copy가 UX Message Guide와 맞는가?
- DB 변경이 migration과 함께 왔는가?
- 중복 실행에 안전한가?
- timezone 기준이 명확한가?
- 오래된 callback 또는 중복 callback을 안전하게 처리하는가?
- 테스트 또는 수동 검증 증거가 있는가?

## 통합 순서

1. Architecture Worker의 schema/time/idempotency 결과를 먼저 통합한다.
2. Bot UX Worker의 command skeleton은 schema contract 이후 통합한다.
3. Scheduler Worker의 planner는 M1 데이터 루프가 생긴 뒤 통합한다.
4. Exposure Sender는 planner가 DB batch를 만들 수 있을 때 통합한다.
5. Review Worker는 callback data format이 확정된 뒤 통합한다.
6. Verification Agent는 각 단계 종료 전 체크리스트를 갱신한다.
