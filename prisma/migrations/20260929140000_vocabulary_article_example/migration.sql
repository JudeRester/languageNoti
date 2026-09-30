-- Additive: optional article (e.g. der/die/das) and an example sentence for a
-- vocabulary item. All nullable so genderless languages and existing rows are
-- unaffected. Nothing existing is altered.
ALTER TABLE "vocabulary_items" ADD COLUMN "article" VARCHAR(16);
ALTER TABLE "vocabulary_items" ADD COLUMN "example_text" TEXT;
ALTER TABLE "vocabulary_items" ADD COLUMN "example_language" VARCHAR(16);
