ALTER TABLE "exposure_batches"
  ADD COLUMN "planned_allowed_window_start" VARCHAR(5),
  ADD COLUMN "planned_allowed_window_end" VARCHAR(5),
  ADD COLUMN "planned_max_pings_per_day" INTEGER;

UPDATE "exposure_batches" AS b
SET
  "planned_allowed_window_start" = s."allowed_window_start",
  "planned_allowed_window_end" = s."allowed_window_end",
  "planned_max_pings_per_day" = s."max_pings_per_day"
FROM "user_settings" AS s
WHERE s."user_id" = b."user_id"
  AND b."status" IN ('scheduled', 'sending');
