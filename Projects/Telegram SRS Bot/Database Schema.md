# Database Schema

Status: active — reference; `prisma/schema.prisma` is authoritative

## Approved Target Extension

Status: draft — approved, not implemented

현재 Prisma는 아래 target extension을 아직 반영하지 않는다. 실제 migration은 additive expand/contract 방식으로 진행한다.

### users 추가

- ui_language
- native_language nullable

### learning_profiles

- id
- user_id
- target_language
- explanation_language
- fallback_language nullable
- fallback_opt_in
- current_cefr nullable
- target_cefr nullable
- daily_target_count
- carryover_enabled
- status
- revision
- normalization_policy_version
- created_at
- updated_at

첫 버전 제약:

- 사용자마다 여러 profile 저장 가능
- active profile은 한 개
- 알림 시간대와 max pings는 user settings에 유지
- daily target과 carryover는 learning profile로 이동

### vocabulary_items 확장

- learning_profile_id
- identity_key
- source_type: manual 또는 corpus
- corpus_release_id nullable
- corpus_lexeme_id nullable
- corpus_sense_id nullable
- selected_gloss_id nullable
- custom_meaning nullable
- meaning_language
- normalization_policy_version

중복 기준:

```text
learning_profile_id + identity_key
```

corpus 항목은 sense ID, 수동 항목은 custom-sense content hash를 identity에 사용한다.

### snapshot 확장

Exposure와 Review item snapshot에 다음을 추가한다.

- learning_profile_id_snapshot
- profile_revision_snapshot
- target_language_snapshot
- explanation_language_snapshot
- source_type_snapshot
- corpus_release_id_snapshot
- corpus_lexeme_id_snapshot
- corpus_sense_id_snapshot
- gloss_id_snapshot
- part_of_speech_snapshot
- example_snapshot
- cefr_snapshot
- display_snapshot JSON
- renderer_version

이미 발송하거나 시작한 snapshot은 profile이나 corpus release가 변경돼도 수정하지 않는다.

### Migration policy

현재 단어·batch·노출·Review·daily state는 폐기 가능한 개발 테스트 데이터다. migration 전에 backup과 대상 건수를 확인한 뒤 학습 데이터만 reset할 수 있다. 사용자 계정과 알림 설정은 유지한다.

reset은 아직 실행하지 않았다.

## 핵심 엔티티

### users

- id
- telegram_user_id
- username
- first_name
- timezone
- status
- created_at
- updated_at

### user_settings

- user_id
- daily_target_count
- allowed_window_start
- allowed_window_end
- max_pings_per_day
- batch_size_mode
- batch_size_override
- min_ping_interval_minutes
- carryover_enabled
- created_at
- updated_at

### vocabulary_items

- id
- user_id
- term
- meaning
- note
- level
- status
- last_exposed_at
- last_reviewed_at
- exposure_count
- review_count
- mistake_count
- created_at
- updated_at

### exposure_batches

- id
- user_id
- scheduled_for
- scheduled_local_time
- learning_date
- idempotency_key
- sent_at
- status
- item_count
- locked_at
- lock_owner
- attempt_count
- last_error
- telegram_message_id
- created_at
- updated_at

### exposure_batch_items

- id
- batch_id
- user_id
- vocabulary_item_id
- sequence
- source
- term_snapshot
- meaning_snapshot
- created_at
- updated_at

### exposure_events

- id
- user_id
- vocabulary_item_id
- sent_at
- opened_at
- batch_id
- source
- sequence
- status
- telegram_message_id
- created_at
- updated_at

### review_sessions

- id
- user_id
- source_exposure_batch_id
- started_at
- ended_at
- status
- item_count
- current_sequence
- expires_at
- last_interaction_at
- telegram_message_id
- created_at
- updated_at

### review_session_items

- id
- review_session_id
- user_id
- vocabulary_item_id
- sequence
- term_snapshot
- meaning_snapshot
- hint_used
- first_interaction_at
- created_at
- updated_at

### review_answers

- id
- review_session_id
- vocabulary_item_id
- result
- response_time_ms
- hint_used
- mistake_count
- answered_at
- sequence
- created_at
- updated_at

### daily_learning_states

- id
- user_id
- learning_date
- target_count
- exposed_count
- reviewed_count
- carryover_count
- backlog_count
- created_at
- updated_at

## 상태값 후보

### users.status

- active
- paused
- blocked

### vocabulary_items.status

- active
- archived

### exposure_batches.status

- scheduled
- sent
- skipped
- failed

### review_sessions.status

- active
- completed
- abandoned

### review_answers.result

- known
- unsure
- unknown

Target extension에서는 뜻 공개 전 회상과 뜻 공개 후 친숙도를 별도 필드 또는 별도 result로 저장한다. 기존 `known`은 `legacy_post_reveal_known`으로 해석하며 숙달 근거로 사용하지 않는다.

## 인덱스 후보

- users.telegram_user_id unique
- target: vocabulary_items learning_profile_id + identity_key unique
- vocabulary_items user_id + status
- exposure_batches user_id + scheduled_for
- exposure_batches idempotency_key unique
- exposure_batch_items batch_id + sequence unique
- exposure_batch_items batch_id + vocabulary_item_id unique
- exposure_batch_items user_id + vocabulary_item_id
- exposure_events user_id + sent_at
- review_sessions source_exposure_batch_id unique
- review_sessions user_id + started_at
- review_session_items review_session_id + sequence unique
- review_session_items review_session_id + vocabulary_item_id unique
- review_session_items user_id + vocabulary_item_id
- review_answers review_session_id + sequence unique
- daily_learning_states user_id + learning_date unique
