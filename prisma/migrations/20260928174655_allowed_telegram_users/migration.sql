-- Add a runtime-manageable Telegram allowlist table. This is additive: it
-- creates only the new table and its unique index and alters nothing existing.

CREATE TABLE "allowed_telegram_users" (
  "id" TEXT NOT NULL,
  "telegram_user_id" VARCHAR(64) NOT NULL,
  "note" VARCHAR(255),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "allowed_telegram_users_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "allowed_telegram_users_telegram_user_id_key"
  ON "allowed_telegram_users"("telegram_user_id");
