-- Add multilingual learning profiles, immutable learning snapshots, and a
-- release-pinned corpus catalog. Existing users and vocabulary are preserved.

CREATE TYPE "LearningProfileStatus" AS ENUM ('active', 'paused', 'archived');
CREATE TYPE "VocabularySourceType" AS ENUM ('manual', 'corpus');
CREATE TYPE "VocabularyIdentityType" AS ENUM ('custom_sense', 'corpus_sense');
CREATE TYPE "CorpusReleaseStatus" AS ENUM ('shadow', 'active', 'quarantined', 'retired');
CREATE TYPE "CorpusReviewStatus" AS ENUM ('unreviewed', 'reviewed', 'rejected');
CREATE TYPE "CorpusContentKind" AS ENUM ('original', 'quoted_licensed');
CREATE TYPE "ReviewResponsePhase" AS ENUM ('queued', 'recall_pending', 'meaning_revealed', 'advanced');

CREATE TABLE "learning_profiles" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "target_language" VARCHAR(16) NOT NULL,
  "explanation_language" VARCHAR(16) NOT NULL,
  "fallback_language" VARCHAR(16),
  "fallback_opt_in" BOOLEAN NOT NULL DEFAULT false,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "daily_target_count" INTEGER NOT NULL DEFAULT 10,
  "carryover_enabled" BOOLEAN NOT NULL DEFAULT true,
  "scheduled_activation_on" DATE,
  "status" "LearningProfileStatus" NOT NULL DEFAULT 'paused',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "learning_profiles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "learning_profiles_user_id_target_language_explanation_language_key"
  ON "learning_profiles"("user_id", "target_language", "explanation_language");
CREATE INDEX "learning_profiles_user_id_status_idx" ON "learning_profiles"("user_id", "status");
CREATE INDEX "learning_profiles_status_scheduled_activation_on_idx"
  ON "learning_profiles"("status", "scheduled_activation_on");
CREATE UNIQUE INDEX "learning_profiles_one_active_per_user"
  ON "learning_profiles"("user_id") WHERE "status" = 'active';
CREATE UNIQUE INDEX "learning_profiles_one_scheduled_per_user"
  ON "learning_profiles"("user_id")
  WHERE "scheduled_activation_on" IS NOT NULL AND "status" = 'paused';
CREATE INDEX "learning_profiles_user_id_scheduled_activation_on_idx"
  ON "learning_profiles"("user_id", "scheduled_activation_on");
ALTER TABLE "learning_profiles"
  ADD CONSTRAINT "learning_profiles_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learning_profiles" ADD CONSTRAINT "learning_profiles_language_check"
  CHECK (
    "target_language" ~ '^[a-z]{2,3}(-[a-z0-9]{2,8})*$'
    AND "explanation_language" ~ '^[a-z]{2,3}(-[a-z0-9]{2,8})*$'
    AND ("fallback_language" IS NULL OR "fallback_language" ~ '^[a-z]{2,3}(-[a-z0-9]{2,8})*$')
  );
ALTER TABLE "learning_profiles" ADD CONSTRAINT "learning_profiles_value_range_check"
  CHECK ("revision" >= 1 AND "daily_target_count" BETWEEN 1 AND 100);
ALTER TABLE "learning_profiles" ADD CONSTRAINT "learning_profiles_fallback_opt_in_check"
  CHECK (
    ("fallback_opt_in" = false AND "fallback_language" IS NULL)
    OR ("fallback_opt_in" = true AND "fallback_language" = 'en')
  );

-- Give pre-migration users a neutral compatibility profile. Product onboarding
-- can schedule a concrete language pair for the next local learning date.
INSERT INTO "learning_profiles" (
  "id", "user_id", "target_language", "explanation_language", "revision",
  "daily_target_count", "carryover_enabled", "status", "created_at", "updated_at"
)
SELECT
  'legacy-profile-' || u."id",
  u."id",
  'und',
  'und',
  1,
  COALESCE(s."daily_target_count", 10),
  COALESCE(s."carryover_enabled", true),
  'active'::"LearningProfileStatus",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "users" u
LEFT JOIN "user_settings" s ON s."user_id" = u."id";

CREATE TABLE "corpus_releases" (
  "id" TEXT NOT NULL,
  "release_key" VARCHAR(128) NOT NULL,
  "language" VARCHAR(16) NOT NULL,
  "schema_version" VARCHAR(32) NOT NULL,
  "policy_version" VARCHAR(64) NOT NULL,
  "status" "CorpusReleaseStatus" NOT NULL DEFAULT 'shadow',
  "license_spdx" VARCHAR(128) NOT NULL,
  "source_url" TEXT,
  "artifact_sha256" VARCHAR(64) NOT NULL,
  "manifest" JSONB NOT NULL,
  "imported_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "activated_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "corpus_releases_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "corpus_lexemes" (
  "id" TEXT NOT NULL,
  "release_id" TEXT NOT NULL,
  "stable_id" VARCHAR(255) NOT NULL,
  "language" VARCHAR(16) NOT NULL,
  "lemma" VARCHAR(255) NOT NULL,
  "normalized_lemma" VARCHAR(255) NOT NULL,
  "part_of_speech" VARCHAR(64),
  "cefr_level" VARCHAR(16),
  "data" JSONB,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "corpus_lexemes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "corpus_senses" (
  "id" TEXT NOT NULL,
  "lexeme_id" TEXT NOT NULL,
  "stable_id" VARCHAR(255) NOT NULL,
  "definition" TEXT,
  "usage_labels" JSONB,
  "cefr_level" VARCHAR(16),
  "data" JSONB,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "corpus_senses_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "corpus_glosses" (
  "id" TEXT NOT NULL,
  "sense_id" TEXT NOT NULL,
  "language" VARCHAR(16) NOT NULL,
  "text" TEXT NOT NULL,
  "review_status" "CorpusReviewStatus" NOT NULL DEFAULT 'unreviewed',
  "provenance" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "corpus_glosses_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "corpus_examples" (
  "id" TEXT NOT NULL,
  "sense_id" TEXT NOT NULL,
  "language" VARCHAR(16) NOT NULL,
  "text" TEXT NOT NULL,
  "content_kind" "CorpusContentKind" NOT NULL DEFAULT 'original',
  "review_status" "CorpusReviewStatus" NOT NULL DEFAULT 'unreviewed',
  "provenance" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "corpus_examples_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "corpus_releases_release_key_key" ON "corpus_releases"("release_key");
CREATE INDEX "corpus_releases_language_status_idx" ON "corpus_releases"("language", "status");
CREATE UNIQUE INDEX "corpus_lexemes_release_id_stable_id_key" ON "corpus_lexemes"("release_id", "stable_id");
CREATE INDEX "corpus_lexemes_language_normalized_lemma_idx" ON "corpus_lexemes"("language", "normalized_lemma");
CREATE UNIQUE INDEX "corpus_senses_lexeme_id_stable_id_key" ON "corpus_senses"("lexeme_id", "stable_id");
CREATE UNIQUE INDEX "corpus_glosses_sense_id_language_text_key" ON "corpus_glosses"("sense_id", "language", "text");
CREATE INDEX "corpus_glosses_language_review_status_idx" ON "corpus_glosses"("language", "review_status");
CREATE INDEX "corpus_examples_sense_id_review_status_idx" ON "corpus_examples"("sense_id", "review_status");

ALTER TABLE "corpus_lexemes" ADD CONSTRAINT "corpus_lexemes_release_id_fkey"
  FOREIGN KEY ("release_id") REFERENCES "corpus_releases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "corpus_senses" ADD CONSTRAINT "corpus_senses_lexeme_id_fkey"
  FOREIGN KEY ("lexeme_id") REFERENCES "corpus_lexemes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "corpus_glosses" ADD CONSTRAINT "corpus_glosses_sense_id_fkey"
  FOREIGN KEY ("sense_id") REFERENCES "corpus_senses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "corpus_examples" ADD CONSTRAINT "corpus_examples_sense_id_fkey"
  FOREIGN KEY ("sense_id") REFERENCES "corpus_senses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "vocabulary_items"
  ADD COLUMN "learning_profile_id" TEXT,
  ADD COLUMN "source_type" "VocabularySourceType" NOT NULL DEFAULT 'manual',
  ADD COLUMN "identity_type" "VocabularyIdentityType" NOT NULL DEFAULT 'custom_sense',
  ADD COLUMN "identity_key" VARCHAR(255),
  ADD COLUMN "meaning_language" VARCHAR(16),
  ADD COLUMN "corpus_release_id" TEXT,
  ADD COLUMN "corpus_sense_id" TEXT,
  ADD COLUMN "selected_gloss_id" TEXT;

UPDATE "vocabulary_items"
SET
  "learning_profile_id" = 'legacy-profile-' || "user_id",
  "identity_key" = 'legacy:' || "id",
  "meaning_language" = 'und';

DROP INDEX "vocabulary_items_user_id_normalized_term_key";
CREATE INDEX "vocabulary_items_user_id_normalized_term_idx"
  ON "vocabulary_items"("user_id", "normalized_term");
CREATE UNIQUE INDEX "vocabulary_items_learning_profile_id_identity_key_key"
  ON "vocabulary_items"("learning_profile_id", "identity_key");
CREATE INDEX "vocabulary_items_learning_profile_id_status_idx"
  ON "vocabulary_items"("learning_profile_id", "status");

ALTER TABLE "vocabulary_items" ADD CONSTRAINT "vocabulary_items_learning_profile_id_fkey"
  FOREIGN KEY ("learning_profile_id") REFERENCES "learning_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "vocabulary_items" ADD CONSTRAINT "vocabulary_items_corpus_release_id_fkey"
  FOREIGN KEY ("corpus_release_id") REFERENCES "corpus_releases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "vocabulary_items" ADD CONSTRAINT "vocabulary_items_corpus_sense_id_fkey"
  FOREIGN KEY ("corpus_sense_id") REFERENCES "corpus_senses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "vocabulary_items" ADD CONSTRAINT "vocabulary_items_selected_gloss_id_fkey"
  FOREIGN KEY ("selected_gloss_id") REFERENCES "corpus_glosses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "vocabulary_items" ADD CONSTRAINT "vocabulary_items_source_reference_check"
  CHECK (
    (
      "source_type" = 'manual'
      AND "identity_type" = 'custom_sense'
      AND "corpus_release_id" IS NULL
      AND "corpus_sense_id" IS NULL
      AND "selected_gloss_id" IS NULL
    )
    OR
    (
      "source_type" = 'corpus'
      AND "identity_type" = 'corpus_sense'
      AND "corpus_release_id" IS NOT NULL
      AND "corpus_sense_id" IS NOT NULL
    )
  );

ALTER TABLE "users" ADD COLUMN "ui_language" VARCHAR(16) NOT NULL DEFAULT 'ko';
ALTER TABLE "users" ADD CONSTRAINT "users_ui_language_check"
  CHECK ("ui_language" ~ '^[a-z]{2,3}(-[a-z0-9]{2,8})*$');

ALTER TABLE "exposure_batches"
  ADD COLUMN "learning_profile_id" TEXT,
  ADD COLUMN "profile_revision" INTEGER,
  ADD COLUMN "plan_sequence" INTEGER,
  ADD COLUMN "target_language_snapshot" VARCHAR(16),
  ADD COLUMN "explanation_language_snapshot" VARCHAR(16),
  ADD COLUMN "fallback_language_snapshot" VARCHAR(16),
  ADD COLUMN "fallback_opt_in_snapshot" BOOLEAN;
CREATE INDEX "exposure_batches_learning_profile_id_learning_date_idx"
  ON "exposure_batches"("learning_profile_id", "learning_date");
CREATE UNIQUE INDEX "exposure_batches_learning_profile_id_learning_date_profile_revision_plan_sequence_key"
  ON "exposure_batches"("learning_profile_id", "learning_date", "profile_revision", "plan_sequence");
ALTER TABLE "exposure_batches" ADD CONSTRAINT "exposure_batches_profile_snapshot_check"
  CHECK (
    ("learning_profile_id" IS NULL AND "profile_revision" IS NULL AND "plan_sequence" IS NULL)
    OR
    (
      "learning_profile_id" IS NOT NULL
      AND "profile_revision" >= 1
      AND "plan_sequence" >= 1
      AND "target_language_snapshot" IS NOT NULL
      AND "explanation_language_snapshot" IS NOT NULL
    )
  );
ALTER TABLE "exposure_batches" ADD CONSTRAINT "exposure_batches_learning_profile_id_fkey"
  FOREIGN KEY ("learning_profile_id") REFERENCES "learning_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "exposure_batch_items"
  ADD COLUMN "source_type_snapshot" "VocabularySourceType",
  ADD COLUMN "meaning_language_snapshot" VARCHAR(16),
  ADD COLUMN "corpus_release_id_snapshot" TEXT,
  ADD COLUMN "corpus_sense_id_snapshot" TEXT,
  ADD COLUMN "selected_gloss_id_snapshot" TEXT,
  ADD COLUMN "display_snapshot" JSONB,
  ADD COLUMN "renderer_version" VARCHAR(64);

ALTER TABLE "review_sessions"
  ADD COLUMN "learning_profile_id" TEXT,
  ADD COLUMN "profile_revision" INTEGER,
  ADD COLUMN "target_language_snapshot" VARCHAR(16),
  ADD COLUMN "explanation_language_snapshot" VARCHAR(16);
ALTER TABLE "review_sessions" ADD CONSTRAINT "review_sessions_learning_profile_id_fkey"
  FOREIGN KEY ("learning_profile_id") REFERENCES "learning_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "review_session_items"
  ADD COLUMN "response_phase" "ReviewResponsePhase" NOT NULL DEFAULT 'queued',
  ADD COLUMN "prompt_version" VARCHAR(64) NOT NULL DEFAULT 'review-recall-v2',
  ADD COLUMN "question_shown_at" TIMESTAMPTZ(3),
  ADD COLUMN "meaning_revealed_at" TIMESTAMPTZ(3),
  ADD COLUMN "advanced_at" TIMESTAMPTZ(3),
  ADD COLUMN "source_type_snapshot" "VocabularySourceType",
  ADD COLUMN "meaning_language_snapshot" VARCHAR(16),
  ADD COLUMN "corpus_release_id_snapshot" TEXT,
  ADD COLUMN "corpus_sense_id_snapshot" TEXT,
  ADD COLUMN "selected_gloss_id_snapshot" TEXT,
  ADD COLUMN "display_snapshot" JSONB,
  ADD COLUMN "renderer_version" VARCHAR(64);

ALTER TABLE "review_answers" RENAME COLUMN "result" TO "recall_result";
ALTER TABLE "review_answers" RENAME COLUMN "answered_at" TO "recall_submitted_at";

UPDATE "review_session_items" AS item
SET
  "response_phase" = 'advanced',
  "prompt_version" = 'legacy-post-reveal-v1',
  "question_shown_at" = COALESCE(item."first_interaction_at", item."created_at"),
  "meaning_revealed_at" = answer."recall_submitted_at",
  "advanced_at" = answer."recall_submitted_at"
FROM "review_answers" AS answer
WHERE answer."review_session_id" = item."review_session_id"
  AND answer."sequence" = item."sequence";

CREATE INDEX "review_session_items_review_session_id_response_phase_idx"
  ON "review_session_items"("review_session_id", "response_phase");

ALTER TABLE "review_session_items"
  ADD CONSTRAINT "review_session_items_response_phase_timestamps_check"
  CHECK (
    ("response_phase" = 'queued' AND "question_shown_at" IS NULL AND "meaning_revealed_at" IS NULL AND "advanced_at" IS NULL)
    OR
    ("response_phase" = 'recall_pending' AND "question_shown_at" IS NOT NULL AND "meaning_revealed_at" IS NULL AND "advanced_at" IS NULL)
    OR
    ("response_phase" = 'meaning_revealed' AND "question_shown_at" IS NOT NULL AND "meaning_revealed_at" IS NOT NULL AND "advanced_at" IS NULL)
    OR
    ("response_phase" = 'advanced' AND "question_shown_at" IS NOT NULL AND "meaning_revealed_at" IS NOT NULL AND "advanced_at" IS NOT NULL)
  ),
  ADD CONSTRAINT "review_session_items_timestamp_order_check"
  CHECK (
    ("meaning_revealed_at" IS NULL OR "meaning_revealed_at" >= "question_shown_at")
    AND ("advanced_at" IS NULL OR "advanced_at" >= "meaning_revealed_at")
  );

ALTER TABLE "daily_learning_states" ADD COLUMN "learning_profile_id" TEXT;
UPDATE "daily_learning_states"
SET "learning_profile_id" = 'legacy-profile-' || "user_id";
CREATE UNIQUE INDEX "daily_learning_states_learning_profile_id_learning_date_key"
  ON "daily_learning_states"("learning_profile_id", "learning_date");
ALTER TABLE "daily_learning_states" ADD CONSTRAINT "daily_learning_states_learning_profile_id_fkey"
  FOREIGN KEY ("learning_profile_id") REFERENCES "learning_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
