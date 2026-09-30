-- Additive: per-user review session size (words checked from an exposure).
-- Default 3 preserves the existing behavior. batch_size_override already exists
-- and is now honored by the planner for per-ping exposure size.
ALTER TABLE "user_settings" ADD COLUMN "review_count" INTEGER NOT NULL DEFAULT 3;
