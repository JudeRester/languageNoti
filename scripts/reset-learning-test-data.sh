#!/usr/bin/env bash
set -euo pipefail

confirmation="${1:-}"
if [[ "$confirmation" != "--confirm=RESET-LEARNING-TEST-DATA" ]]; then
  printf 'Refusing to reset data. Re-run with --confirm=RESET-LEARNING-TEST-DATA.\n' >&2
  exit 2
fi

if [[ -z "${PSQL_DATABASE_URL:-}" ]]; then
  printf 'PSQL_DATABASE_URL is required. Load the project environment first.\n' >&2
  exit 2
fi

psql "$PSQL_DATABASE_URL" -X -v ON_ERROR_STOP=1 <<'SQL'
BEGIN;

CREATE TEMP TABLE reset_preserved_rows (
  table_name text PRIMARY KEY,
  rows_snapshot jsonb NOT NULL
) ON COMMIT DROP;

INSERT INTO reset_preserved_rows (table_name, rows_snapshot)
SELECT 'users', COALESCE(jsonb_agg(to_jsonb(t) ORDER BY id), '[]'::jsonb)
FROM users AS t
UNION ALL
SELECT 'user_settings', COALESCE(jsonb_agg(to_jsonb(t) ORDER BY user_id), '[]'::jsonb)
FROM user_settings AS t;

TRUNCATE TABLE
  review_answers,
  review_session_items,
  review_sessions,
  exposure_events,
  exposure_batch_items,
  exposure_batches,
  daily_learning_states,
  vocabulary_items
RESTART IDENTITY;

DO $preservation_guard$
DECLARE
  expected_users jsonb;
  expected_settings jsonb;
  actual_users jsonb;
  actual_settings jsonb;
BEGIN
  SELECT rows_snapshot INTO expected_users
  FROM reset_preserved_rows
  WHERE table_name = 'users';

  SELECT rows_snapshot INTO expected_settings
  FROM reset_preserved_rows
  WHERE table_name = 'user_settings';

  SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY id), '[]'::jsonb)
    INTO actual_users
  FROM users AS t;

  SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY user_id), '[]'::jsonb)
    INTO actual_settings
  FROM user_settings AS t;

  IF actual_users IS DISTINCT FROM expected_users
     OR actual_settings IS DISTINCT FROM expected_settings THEN
    RAISE EXCEPTION 'preservation check failed for users or user_settings';
  END IF;
END
$preservation_guard$;

COMMIT;

SELECT 'users' AS table_name, count(*) AS row_count FROM users
UNION ALL
SELECT 'user_settings', count(*) FROM user_settings
UNION ALL
SELECT 'vocabulary_items', count(*) FROM vocabulary_items
UNION ALL
SELECT 'exposure_batches', count(*) FROM exposure_batches
UNION ALL
SELECT 'review_sessions', count(*) FROM review_sessions
UNION ALL
SELECT 'daily_learning_states', count(*) FROM daily_learning_states
ORDER BY table_name;
SQL
