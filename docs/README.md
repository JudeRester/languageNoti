# Documentation Index

Status: active

이 저장소의 문서는 역할별로 구분한다. 현재 상태를 찾기 위해 구현 로그 전체를 읽지 않는다.

## Authority Order

충돌할 때 아래 순서로 판단한다.

1. [Architecture Review - 2026-10-01](./architecture-review-2026-10-01.md) — 현재 라이브 런타임과 운영 결정
2. [아키텍처 및 학습 스택 재평가 담론](./architecture-and-learning-stack-reassessment-2026-10-01.ko.md) — 장기 스택의 승인 상태와 열린 평가 범위
3. [MVP Readiness Snapshot](./mvp-readiness-snapshot.md) — 제품 수락 상태와 파일럿 근거
4. [MVP Milestones](../Projects/Telegram%20SRS%20Bot/MVP%20Milestones.md) — 제품 단계 정의
5. [Verification Gates](../Projects/Telegram%20SRS%20Bot/Verification%20Gates.md) — pass/no-go 기준
6. [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md) — 현재 운영 명령
7. [Linux Runtime Standard](./linux-runtime-standard.md) — 환경 기준
8. 제품 명세와 역사적 구현 기록

## Architecture

아래 문서가 서로 다른 층과 결정 범위를 설명한다.

- [제품 아키텍처 (코드 구조)](./architecture.md) — 모듈 지도, 의존 방향, 포트-어댑터, 확장 지점
- [Technical Architecture](../Projects/Telegram%20SRS%20Bot/Technical%20Architecture.md) — 스택 선택 근거와 대안
- [System Flow and Architecture](./system-flow-and-architecture.md) — 런타임 스냅샷과 흐름도
- [Architecture Review - 2026-10-01](./architecture-review-2026-10-01.md) - live runtime findings and priorities
- [아키텍처 및 학습 스택 재평가 담론](./architecture-and-learning-stack-reassessment-2026-10-01.ko.md) — 스택 선정 이력, 다자 토론, 미래 학습 기능을 포함한 재평가 범위

## Active Operator Documents

지금 실행하거나 참조하는 문서다.

- [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md)
- [Telegram Bot Polling Service](./bot-polling-service.md)
- [Production Exposure Scheduler](./production-scheduler.md)
- [systemd User Service Linger Operations Guide](./user-service-linger-runbook.md)
- [Admin 페이지 (allowlist 관리·모니터링)](./admin-page.md)
- [nginx 리버스 프록시 + TLS 런북](./nginx-admin-proxy.md)
- [프로젝트 백로그](./backlog.md)
- [One-User Pilot Coordinator](./pilot-coordinator.md)
- [Linux Runtime Standard](./linux-runtime-standard.md)
- [User-Local Planning and Timezone Policy](./timezone-planning-policy.md)
- [PostgreSQL Account Setup](./postgresql-account-setup.md)
- [M18 MVP Smoke Checklist](./mvp-smoke-checklist.md)
- [M20 Pilot Readiness Gate](./pilot-readiness-gate.md)
- [M21 Runtime Evidence Queries](./runtime-evidence-queries.md)
- [M33 Scheduler Readiness Decision](./scheduler-readiness-decision.md)
- [M34 Sender State Diagnostics](./sender-state-diagnostics.md)
- [M36 Runtime Evidence Capture](./runtime-evidence-capture.md)
- [M37 Evidence Pack Audit](./evidence-pack-audit.md)
- [M42 Operator Decision Matrix](./operator-decision-matrix.md)
- [M44 Operator Stop Drill](./operator-stop-drill.md)
- [M45 Sender Recovery Note](./sender-recovery-note.md)
- [M46 Pilot Daily Evidence](./pilot-daily-evidence.md)
- [M6 Pilot Runbook](./pilot-runbook.md)
- [German-Korean Corpus Shadow Runbook](./de-ko-corpus-shadow-runbook.md)

## Run History

종료된 실행 기록이다. 현재 명령을 지시하지 않는다.

- [Pilot Run Closure — 2026-08-27](./pilot-run-closure-2026-08-27.md) — 마지막 완료 실행
- [Pilot Run Start — 2026-08-27](./pilot-run-start-2026-08-27.md) — 해당 실행의 활성화 기록
- [Pilot Run Closure — 2026-08-19](./pilot-run-closure-2026-08-19.md) — 이전 미완료 실행
- [Multilingual Rollout Record](./multilingual-rollout-2026-07-20.md) — D-01~D-08 롤아웃 기록

## Open Decisions

- [SRS 스케줄링 구현 계획 (2026-11-04)](./srs-scheduling-plan-2026-11-04.md) — Node 24 업그레이드, 하루 신규 단어 할당, 사다리/FSRS 간격 반복, 평가 4단계 (draft, 구현 전)
- [아키텍처 및 학습 스택 재평가 담론](./architecture-and-learning-stack-reassessment-2026-10-01.ko.md) — DB 이관 제외, Prisma·Mk.2·학습 스케줄러의 미결정 사항
- [M6 남은 작업 — 상세 컨텍스트 (한글)](./m6-remaining-work-context-2026-09-28.ko.md) / [영문](./m6-remaining-work-context-2026-09-28.md)
- [문서 구조 리뷰 (2026-09-28)](./documentation-structure-review-2026-09-28.md)
- [파일럿 시뮬레이션 분리 검토 (2026-09-28)](./pilot-simulation-separation-2026-09-28.ko.md)

## Numbering Model

이 저장소에는 서로 다른 세 번호 체계가 섞여 있다.

- Product capabilities: M0-M5. 사용자 학습 루프의 기능 단계를 정의한다.
- Technical slices: M7-M13. persistence와 callback 구현 단계를 정의한다.
- Release milestone: M6. 파일럿 실행 후 제품 수락 여부를 판정하는 현재 단계다.
- Historical work-item IDs: M14-M86. 구현·안전성·증거 도구를 추가한 작업 기록이며 제품 진행률이 아니다.

`docs/m*.md`와 `Projects/Telegram SRS Bot/logs/M* Implementation Log.md`의 M 번호는 대부분 역사적 작업 ID다. 구현 로그는 `Projects/Telegram SRS Bot/logs/`로 분리 보관한다(README: [logs](../Projects/Telegram%20SRS%20Bot/logs/README.md)). 최신 상태는 파일 번호가 가장 큰 문서가 아니라 readiness snapshot으로 판단한다.

## Product Documents

제품 명세와 설계 문서는 [Product Documentation Index](../Projects/Telegram%20SRS%20Bot/README.md)에서 찾는다.

## Research Data

- [Multilingual Corpus Pilot](./corpus-pilot.md) — CEFR·의미·용법·라이선스 조건을 만족하는 별도 데이터 수집 경로
- [Corpus Dataset Standard](./corpus-dataset-standard.md) — 향후 단어 수집용 v2 레코드 모델, 출처·릴리스 manifest, 단계별 승인 조건
- [Multilingual Learning and Corpus Multi-Agent Meeting](./multilingual-learning-policy-meeting-2026-07-20.md) — 다국어 학습·코퍼스 연동 합의안, 정책 결정 대기 항목, 병렬 에이전트 운영 방식
- [Multilingual Rollout Record](./multilingual-rollout-2026-07-20.md) — D-01~D-08 구현, DB migration, synthetic canary, 남은 실제 pilot gate
- [German-Korean Corpus Shadow Runbook](./de-ko-corpus-shadow-runbook.md) — 30-sense 내부 release의 audit/import/노출 차단 절차

## Status Labels

- `active`: 현재 기준 문서
- `current`: 현재 실행 경로
- `draft`: 아직 사람의 검토 또는 실제 증거가 필요한 템플릿
- `historical`: 당시 구현 결정을 보존하지만 현재 명령을 지시하지 않음
- `superseded`: 다른 기준 문서로 대체됨

Historical 문서의 PowerShell 또는 Docker 전제는 당시 기록일 뿐이다. 현재 운영 명령은 Linux/Bash 기준 문서만 따른다.
