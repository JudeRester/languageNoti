-- Add administrator accounts for the admin page login. This is additive: it
-- creates only the new table and its unique index and alters nothing existing.

CREATE TABLE "admin_users" (
  "id" TEXT NOT NULL,
  "username" VARCHAR(64) NOT NULL,
  "password_hash" VARCHAR(255) NOT NULL,
  "last_login_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "admin_users_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "admin_users_username_key"
  ON "admin_users"("username");
