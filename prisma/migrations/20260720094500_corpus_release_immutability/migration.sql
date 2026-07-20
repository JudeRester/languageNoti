-- Corpus release identity and payload are immutable after import. Lifecycle
-- status and activation timestamps remain mutable through explicit promotion.
CREATE FUNCTION prevent_corpus_release_payload_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.release_key IS DISTINCT FROM OLD.release_key
     OR NEW.language IS DISTINCT FROM OLD.language
     OR NEW.schema_version IS DISTINCT FROM OLD.schema_version
     OR NEW.policy_version IS DISTINCT FROM OLD.policy_version
     OR NEW.license_spdx IS DISTINCT FROM OLD.license_spdx
     OR NEW.source_url IS DISTINCT FROM OLD.source_url
     OR NEW.artifact_sha256 IS DISTINCT FROM OLD.artifact_sha256
     OR NEW.manifest IS DISTINCT FROM OLD.manifest
     OR NEW.imported_at IS DISTINCT FROM OLD.imported_at
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'corpus release payload is immutable for release_key=%', OLD.release_key;
  END IF;
  RETURN NEW;
END
$function$;

CREATE TRIGGER corpus_releases_immutable_payload
BEFORE UPDATE ON corpus_releases
FOR EACH ROW
EXECUTE FUNCTION prevent_corpus_release_payload_mutation();
