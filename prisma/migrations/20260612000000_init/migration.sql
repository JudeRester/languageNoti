-- Initial schema for the Telegram SRS MVP.

CREATE TYPE "UserStatus" AS ENUM ('active', 'paused', 'blocked');
CREATE TYPE "VocabularyStatus" AS ENUM ('active', 'archived');
CREATE TYPE "BatchStatus" AS ENUM ('scheduled', 'sending', 'sent', 'skipped', 'failed');
CREATE TYPE "BatchSizeMode" AS ENUM ('auto', 'manual');
CREATE TYPE "ExposureEventStatus" AS ENUM ('sent', 'failed', 'skipped');
CREATE TYPE "ExposureEventSource" AS ENUM ('scheduled', 'manual', 'carryover');
CREATE TYPE "ReviewSessionStatus" AS ENUM ('active', 'completed', 'abandoned', 'expired');
CREATE TYPE "ReviewResult" AS ENUM ('known', 'unsure', 'unknown');

CREATE TABLE "users" (
  "id" TEXT NOT NULL,
  "telegram_user_id" VARCHAR(64) NOT NULL,
  "username" VARCHAR(255),
  "first_name" VARCHAR(255),
  "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Seoul',
  "status" "UserStatus" NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "user_settings" (
  "user_id" TEXT NOT NULL,
  "daily_target_count" INTEGER NOT NULL DEFAULT 10,
  "allowed_window_start" VARCHAR(5) NOT NULL DEFAULT '09:00',
  "allowed_window_end" VARCHAR(5) NOT NULL DEFAULT '21:00',
  "max_pings_per_day" INTEGER NOT NULL DEFAULT 2,
  "batch_size_mode" "BatchSizeMode" NOT NULL DEFAULT 'auto',
  "batch_size_override" INTEGER,
  "min_ping_interval_minutes" INTEGER NOT NULL DEFAULT 90,
  "carryover_enabled" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "user_settings_pkey" PRIMARY KEY ("user_id")
);

CREATE TABLE "vocabulary_items" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "term" VARCHAR(255) NOT NULL,
  "normalized_term" VARCHAR(255) NOT NULL,
  "meaning" TEXT NOT NULL,
  "note" TEXT,
  "level" VARCHAR(64),
  "status" "VocabularyStatus" NOT NULL DEFAULT 'active',
  "last_exposed_at" TIMESTAMPTZ(3),
  "last_reviewed_at" TIMESTAMPTZ(3),
  "exposure_count" INTEGER NOT NULL DEFAULT 0,
  "review_count" INTEGER NOT NULL DEFAULT 0,
  "mistake_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "vocabulary_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "exposure_batches" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "learning_date" DATE NOT NULL,
  "scheduled_for" TIMESTAMPTZ(3) NOT NULL,
  "scheduled_local_time" VARCHAR(5) NOT NULL DEFAULT '00:00',
  "idempotency_key" VARCHAR(255) NOT NULL,
  "sent_at" TIMESTAMPTZ(3),
  "status" "BatchStatus" NOT NULL DEFAULT 'scheduled',
  "item_count" INTEGER NOT NULL DEFAULT 0,
  "locked_at" TIMESTAMPTZ(3),
  "lock_owner" VARCHAR(255),
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "last_error" TEXT,
  "telegram_message_id" VARCHAR(255),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "exposure_batches_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "exposure_batch_items" (
  "id" TEXT NOT NULL,
  "batch_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "vocabulary_item_id" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "source" "ExposureEventSource" NOT NULL DEFAULT 'scheduled',
  "term_snapshot" VARCHAR(255) NOT NULL,
  "meaning_snapshot" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "exposure_batch_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "exposure_events" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "vocabulary_item_id" TEXT NOT NULL,
  "batch_id" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "source" "ExposureEventSource" NOT NULL DEFAULT 'scheduled',
  "status" "ExposureEventStatus" NOT NULL DEFAULT 'sent',
  "sent_at" TIMESTAMPTZ(3),
  "opened_at" TIMESTAMPTZ(3),
  "telegram_message_id" VARCHAR(255),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "exposure_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "review_sessions" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "source_exposure_batch_id" TEXT,
  "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ended_at" TIMESTAMPTZ(3),
  "status" "ReviewSessionStatus" NOT NULL DEFAULT 'active',
  "item_count" INTEGER NOT NULL DEFAULT 0,
  "current_sequence" INTEGER NOT NULL DEFAULT 0,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "last_interaction_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "telegram_message_id" VARCHAR(255),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "review_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "review_session_items" (
  "id" TEXT NOT NULL,
  "review_session_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "vocabulary_item_id" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "term_snapshot" VARCHAR(255) NOT NULL,
  "meaning_snapshot" TEXT NOT NULL,
  "hint_used" BOOLEAN NOT NULL DEFAULT false,
  "first_interaction_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "review_session_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "review_answers" (
  "id" TEXT NOT NULL,
  "review_session_id" TEXT NOT NULL,
  "vocabulary_item_id" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "result" "ReviewResult" NOT NULL,
  "response_time_ms" INTEGER,
  "hint_used" BOOLEAN NOT NULL DEFAULT false,
  "mistake_count" INTEGER NOT NULL DEFAULT 0,
  "answered_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "review_answers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "daily_learning_states" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "learning_date" DATE NOT NULL,
  "target_count" INTEGER NOT NULL DEFAULT 0,
  "exposed_count" INTEGER NOT NULL DEFAULT 0,
  "reviewed_count" INTEGER NOT NULL DEFAULT 0,
  "carryover_count" INTEGER NOT NULL DEFAULT 0,
  "backlog_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "daily_learning_states_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "users_telegram_user_id_key" ON "users"("telegram_user_id");

CREATE UNIQUE INDEX "vocabulary_items_user_id_normalized_term_key" ON "vocabulary_items"("user_id", "normalized_term");
CREATE INDEX "vocabulary_items_user_id_status_idx" ON "vocabulary_items"("user_id", "status");

CREATE UNIQUE INDEX "exposure_batches_idempotency_key_key" ON "exposure_batches"("idempotency_key");
CREATE INDEX "exposure_batches_user_id_scheduled_for_idx" ON "exposure_batches"("user_id", "scheduled_for");
CREATE INDEX "exposure_batches_status_scheduled_for_idx" ON "exposure_batches"("status", "scheduled_for");

CREATE UNIQUE INDEX "exposure_batch_items_batch_id_sequence_key" ON "exposure_batch_items"("batch_id", "sequence");
CREATE UNIQUE INDEX "exposure_batch_items_batch_id_vocabulary_item_id_key" ON "exposure_batch_items"("batch_id", "vocabulary_item_id");
CREATE INDEX "exposure_batch_items_user_id_vocabulary_item_id_idx" ON "exposure_batch_items"("user_id", "vocabulary_item_id");
CREATE INDEX "exposure_batch_items_vocabulary_item_id_idx" ON "exposure_batch_items"("vocabulary_item_id");

CREATE UNIQUE INDEX "exposure_events_batch_id_sequence_key" ON "exposure_events"("batch_id", "sequence");
CREATE INDEX "exposure_events_user_id_sent_at_idx" ON "exposure_events"("user_id", "sent_at");

CREATE UNIQUE INDEX "review_sessions_source_exposure_batch_id_key" ON "review_sessions"("source_exposure_batch_id");
CREATE INDEX "review_sessions_user_id_started_at_idx" ON "review_sessions"("user_id", "started_at");
CREATE INDEX "review_sessions_status_expires_at_idx" ON "review_sessions"("status", "expires_at");

CREATE UNIQUE INDEX "review_session_items_review_session_id_sequence_key" ON "review_session_items"("review_session_id", "sequence");
CREATE UNIQUE INDEX "review_session_items_review_session_id_vocabulary_item_id_key" ON "review_session_items"("review_session_id", "vocabulary_item_id");
CREATE INDEX "review_session_items_user_id_vocabulary_item_id_idx" ON "review_session_items"("user_id", "vocabulary_item_id");

CREATE UNIQUE INDEX "review_answers_review_session_id_sequence_key" ON "review_answers"("review_session_id", "sequence");
CREATE UNIQUE INDEX "review_answers_review_session_id_vocabulary_item_id_key" ON "review_answers"("review_session_id", "vocabulary_item_id");
CREATE INDEX "review_answers_vocabulary_item_id_answered_at_idx" ON "review_answers"("vocabulary_item_id", "answered_at");

CREATE UNIQUE INDEX "daily_learning_states_user_id_learning_date_key" ON "daily_learning_states"("user_id", "learning_date");

ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "vocabulary_items" ADD CONSTRAINT "vocabulary_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "exposure_batches" ADD CONSTRAINT "exposure_batches_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "exposure_batch_items" ADD CONSTRAINT "exposure_batch_items_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "exposure_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "exposure_batch_items" ADD CONSTRAINT "exposure_batch_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "exposure_batch_items" ADD CONSTRAINT "exposure_batch_items_vocabulary_item_id_fkey" FOREIGN KEY ("vocabulary_item_id") REFERENCES "vocabulary_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "exposure_events" ADD CONSTRAINT "exposure_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "exposure_events" ADD CONSTRAINT "exposure_events_vocabulary_item_id_fkey" FOREIGN KEY ("vocabulary_item_id") REFERENCES "vocabulary_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "exposure_events" ADD CONSTRAINT "exposure_events_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "exposure_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "review_sessions" ADD CONSTRAINT "review_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "review_sessions" ADD CONSTRAINT "review_sessions_source_exposure_batch_id_fkey" FOREIGN KEY ("source_exposure_batch_id") REFERENCES "exposure_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "review_session_items" ADD CONSTRAINT "review_session_items_review_session_id_fkey" FOREIGN KEY ("review_session_id") REFERENCES "review_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "review_session_items" ADD CONSTRAINT "review_session_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "review_session_items" ADD CONSTRAINT "review_session_items_vocabulary_item_id_fkey" FOREIGN KEY ("vocabulary_item_id") REFERENCES "vocabulary_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "review_answers" ADD CONSTRAINT "review_answers_review_session_id_fkey" FOREIGN KEY ("review_session_id") REFERENCES "review_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "review_answers" ADD CONSTRAINT "review_answers_vocabulary_item_id_fkey" FOREIGN KEY ("vocabulary_item_id") REFERENCES "vocabulary_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "daily_learning_states" ADD CONSTRAINT "daily_learning_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
