-- Record every Telegram command attempt (allowed and refused) so the admin
-- page can list recent senders and their IDs. This is additive: it creates
-- only the new enum type, the new table, and its indexes, and alters nothing
-- existing. An audit row here is deliberately NOT user data.

CREATE TYPE "CommandAttemptOutcome" AS ENUM ('allowed', 'refused');

CREATE TABLE "telegram_command_attempts" (
  "id" TEXT NOT NULL,
  "telegram_user_id" VARCHAR(64) NOT NULL,
  "username" VARCHAR(255),
  "first_name" VARCHAR(255),
  "command" VARCHAR(64) NOT NULL,
  "outcome" "CommandAttemptOutcome" NOT NULL,
  "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "telegram_command_attempts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "telegram_command_attempts_telegram_user_id_idx"
  ON "telegram_command_attempts"("telegram_user_id");

CREATE INDEX "telegram_command_attempts_occurred_at_idx"
  ON "telegram_command_attempts"("occurred_at");
