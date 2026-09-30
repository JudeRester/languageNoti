# Event Tracking Spec

Status: draft — pilot measurement contract

## 목적

v0.1의 성공 여부를 알림 기반 학습 루프 관점에서 측정한다.

## 핵심 지표

### Daily Exposure Delivery Rate

예정된 Exposure batch 중 실제 발송 성공 비율.

### Exposure Completion Proxy

하루 목표 대비 실제 노출된 단어 수 비율.

### Review Start Rate

Exposure를 받은 날 중 사용자가 Review를 시작한 비율.

> 분모 주의 (미해결 충돌): 이 스펙은 Review Start Rate를 **날짜 기준**(노출이 있던 날
> 중 Review를 시작한 날의 비율)으로 정의한다. `src/pilot/simulation.ts`의
> `calculatePilotMetrics`도 이 날짜 기준(`totalReviewedDays / days.length`)을 쓴다.
> 그러나 `docs/pilot-readiness-gate.md`는 **배치 기준**(review sessions ÷ sent
> exposure batches)으로 정의하며, 종료된 파일럿의 보고 수치 4/26 = 15.4%가 그 배치
> 기준이다. 두 정의는 같은 지표가 아니다. 어느 분모를 표준으로 할지는 아직 결정되지
> 않았다 — [M6 남은 작업 컨텍스트](../../docs/m6-remaining-work-context-2026-09-28.ko.md)
> 항목 4에서 확정한다.

### Carryover Stability

backlog가 3일 이상 계속 증가하지 않는 사용자 비율.

### 7-day Active Days

첫 사용 후 7일 동안 Exposure를 받은 날짜 수.

## 이벤트 후보

### user_started

- user_id
- telegram_user_id
- timezone
- occurred_at

### vocabulary_added

- user_id
- vocabulary_item_id
- occurred_at

### exposure_batch_planned

- user_id
- batch_id
- learning_date
- scheduled_for
- item_count
- occurred_at

### exposure_batch_sent

- user_id
- batch_id
- learning_date
- telegram_message_id
- item_count
- occurred_at

### exposure_batch_opened

- user_id
- batch_id
- opened_at
- source_callback

### exposure_batch_failed

- user_id
- batch_id
- error_code
- attempt_count
- occurred_at

### review_started

- user_id
- review_session_id
- source
- item_count
- occurred_at

### review_answered

- user_id
- review_session_id
- vocabulary_item_id
- result
- response_time_ms
- hint_used
- occurred_at

### carryover_created

- user_id
- learning_date
- carryover_count
- backlog_count
- occurred_at

### settings_changed

- user_id
- field
- old_value
- new_value
- occurred_at
