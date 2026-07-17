# Database Schema

Status: reference — `prisma/schema.prisma` is authoritative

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

## 인덱스 후보

- users.telegram_user_id unique
- vocabulary_items user_id + term unique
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
