-- Preserve old-code Review compatibility while retaining recall semantics in
-- the application model and prompt version.
ALTER TABLE review_answers RENAME COLUMN recall_result TO result;
ALTER TABLE review_answers RENAME COLUMN recall_submitted_at TO answered_at;

UPDATE corpus_examples
SET content_kind = 'generated'
WHERE provenance->>'sourceContentKind' = 'generated';

-- A corpus learning item must pin a release, sense, and selected gloss.
ALTER TABLE vocabulary_items DROP CONSTRAINT vocabulary_items_source_reference_check;
ALTER TABLE vocabulary_items ADD CONSTRAINT vocabulary_items_source_reference_check
  CHECK (
    (
      source_type = 'manual'
      AND identity_type = 'custom_sense'
      AND corpus_release_id IS NULL
      AND corpus_sense_id IS NULL
      AND selected_gloss_id IS NULL
    )
    OR
    (
      source_type = 'corpus'
      AND identity_type = 'corpus_sense'
      AND corpus_release_id IS NOT NULL
      AND corpus_sense_id IS NOT NULL
      AND selected_gloss_id IS NOT NULL
    )
  );

CREATE FUNCTION prevent_corpus_release_delete()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  RAISE EXCEPTION 'corpus release is immutable for release_key=%', OLD.release_key;
END
$function$;

CREATE TRIGGER corpus_releases_prevent_delete
BEFORE DELETE ON corpus_releases
FOR EACH ROW
EXECUTE FUNCTION prevent_corpus_release_delete();

CREATE FUNCTION prevent_corpus_child_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  RAISE EXCEPTION 'corpus release content is immutable in table=%', TG_TABLE_NAME;
END
$function$;

CREATE TRIGGER corpus_lexemes_immutable
BEFORE UPDATE OR DELETE ON corpus_lexemes
FOR EACH ROW EXECUTE FUNCTION prevent_corpus_child_mutation();
CREATE TRIGGER corpus_senses_immutable
BEFORE UPDATE OR DELETE ON corpus_senses
FOR EACH ROW EXECUTE FUNCTION prevent_corpus_child_mutation();
CREATE TRIGGER corpus_glosses_immutable
BEFORE UPDATE OR DELETE ON corpus_glosses
FOR EACH ROW EXECUTE FUNCTION prevent_corpus_child_mutation();
CREATE TRIGGER corpus_examples_immutable
BEFORE UPDATE OR DELETE ON corpus_examples
FOR EACH ROW EXECUTE FUNCTION prevent_corpus_child_mutation();
