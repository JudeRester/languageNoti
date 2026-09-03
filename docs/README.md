# Documentation Index

Status: active

이 저장소의 문서는 역할별로 구분한다. 현재 상태를 찾기 위해 구현 로그 전체를 읽지 않는다.

## Authority Order

충돌할 때 아래 순서로 판단한다.

1. [MVP Readiness Snapshot](./m38-mvp-readiness-snapshot.md) — 현재 상태와 다음 차단 요소
2. [MVP Milestones](../Projects/Telegram%20SRS%20Bot/MVP%20Milestones.md) — 제품 단계 정의
3. [Verification Gates](../Projects/Telegram%20SRS%20Bot/Verification%20Gates.md) — pass/no-go 기준
4. [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md) — 현재 운영 명령
5. [Linux Runtime Standard](./linux-runtime-standard.md) — 환경 기준
6. 제품 명세와 역사적 구현 기록

## Active Operator Documents

- [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md)
- [Telegram Bot Polling Service](./bot-polling-service.md)
- [One-User Pilot Coordinator](./pilot-coordinator.md)
- [Pilot Run Closure — 2026-08-27](./pilot-run-closure-2026-08-27.md)
- [Linux Runtime Standard](./linux-runtime-standard.md)
- [System Flow and Architecture](./system-flow-and-architecture.md)
- [User-Local Planning and Timezone Policy](./timezone-planning-policy.md)
- [PostgreSQL Account Setup](./postgresql-account-setup.md)
- [M18 MVP Smoke Checklist](./m18-mvp-smoke-checklist.md)
- [M20 Pilot Readiness Gate](./m20-pilot-readiness-gate.md)
- [M21 Runtime Evidence Queries](./m21-runtime-evidence-queries.md)
- [M33 Scheduler Readiness Decision](./m33-scheduler-readiness-decision.md)
- [M34 Sender State Diagnostics](./m34-sender-state-diagnostics.md)
- [M36 Runtime Evidence Capture](./m36-runtime-evidence-capture.md)
- [M37 Evidence Pack Audit](./m37-evidence-pack-audit.md)
- [M42 Operator Decision Matrix](./m42-pre-m20-operator-decision-matrix.md)
- [M44 Operator Stop Drill](./m44-operator-stop-drill.md)
- [M45 Sender Recovery Note](./m45-sender-recovery-note.md)
- [Pilot Run Closure — 2026-08-19](./pilot-run-closure-2026-08-19.md)
- [Pilot Run Start — 2026-08-27](./pilot-run-start-2026-08-27.md) — historical activation record
- [M46 Pilot Daily Evidence](./m46-pilot-daily-evidence.md)
- [M6 Pilot Runbook](./m6-pilot-runbook.md)
- [Multilingual Rollout Record](./multilingual-rollout-2026-07-20.md)
- [German-Korean Corpus Shadow Runbook](./de-ko-corpus-shadow-runbook.md)

## Numbering Model

이 저장소에는 서로 다른 세 번호 체계가 섞여 있다.

- Product capabilities: M0-M5. 사용자 학습 루프의 기능 단계를 정의한다.
- Technical slices: M7-M13. persistence와 callback 구현 단계를 정의한다.
- Release milestone: M6. 파일럿 실행 후 제품 수락 여부를 판정하는 현재 단계다.
- Historical work-item IDs: M14-M86. 구현·안전성·증거 도구를 추가한 작업 기록이며 제품 진행률이 아니다.

`docs/m*.md`와 `Projects/Telegram SRS Bot/M* Implementation Log.md`의 M 번호는 대부분 역사적 작업 ID다. 최신 상태는 파일 번호가 가장 큰 문서가 아니라 readiness snapshot으로 판단한다.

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
