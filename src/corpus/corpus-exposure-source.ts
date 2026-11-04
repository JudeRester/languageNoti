import type { PrismaClient } from "@prisma/client";

const placeholderExamplePrefix = "Dies ist ein Beispielsatz mit ";

export function isPlaceholderExample(text: string): boolean {
  return text.trim().startsWith(placeholderExamplePrefix);
}

/**
 * Reference-corpus exposure source.
 *
 * Design (per the reference-corpus model):
 *  - Imported corpus data first lives in corpus_* tables as immutable shadow
 *    reference data. Shadow and quarantined releases are never user-facing.
 *  - Only an explicitly active release may supply planning candidates. From
 *    active releases, we pick the next highest-frequency
 *    corpus senses (wordfreq priority) for the user's target->explanation
 *    language pair that the user has not already studied, and materialize ONLY
 *    those few into vocabulary_items with corpus provenance. Being selected for
 *    exposure is what "records" a word — nothing else is copied.
 *
 * wordfreq ordering: the corpus is built frequency-descending across releases
 * (batch-0001 = most frequent). We parse the batch number from release_key and
 * order by (batchNumber ASC, lexeme insertion order ASC), so smaller = more
 * frequent. The canary release (no batch number) sorts last.
 */

export type CorpusCandidate = {
  senseId: string;
  releaseId: string;
  selectedGlossId: string;
  term: string;
  meaning: string;
  article: string | null;
  exampleText: string | null;
};

type RawRow = {
  sense_id: string;
  release_id: string;
  gloss_id: string;
  lemma: string;
  meaning: string;
  sense_data: unknown;
  example_text: string | null;
};

export class CorpusExposureSource {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Return up to `limit` highest-frequency corpus senses for the language pair
   * that the user has NOT already recorded in their vocabulary (by corpus_sense_id).
   */
  async listTopUnseenCandidates(input: {
    userId: string;
    learningProfileId: string;
    targetLanguage: string;
    explanationLanguage: string;
    limit: number;
  }): Promise<CorpusCandidate[]> {
    const { userId, learningProfileId, targetLanguage, explanationLanguage, limit } = input;
    if (limit <= 0) return [];

    // One row per SENSE. wordfreq is measured per WORD (lexeme), so all senses of
    // one lemma share the same frequency rank; they are ordered consecutively by
    // the lexeme's rank, then by sense order. Each distinct sense is its own
    // learning item (e.g. Bank=은행 and Bank=벤치 both appear). Only senses the
    // user has not already studied are returned.
    const rows = await this.prisma.$queryRaw<RawRow[]>`
      SELECT s.id AS sense_id,
             l.release_id AS release_id,
             g.id AS gloss_id,
             l.lemma AS lemma,
             g.text AS meaning,
             s.data AS sense_data,
             (
               SELECT e.text FROM corpus_examples e
               WHERE e.sense_id = s.id
                 AND e.language = ${targetLanguage}
                 AND e.text NOT LIKE ${placeholderExamplePrefix + "%"}
               ORDER BY e.created_at ASC, e.id ASC
               LIMIT 1
             ) AS example_text
      FROM corpus_senses s
      INNER JOIN corpus_lexemes l ON l.id = s.lexeme_id
      INNER JOIN corpus_releases r ON r.id = l.release_id
      INNER JOIN corpus_glosses g ON g.sense_id = s.id AND g.language = ${explanationLanguage}
      WHERE l.language = ${targetLanguage}
        AND r.status = 'active'
        AND NOT EXISTS (
          SELECT 1 FROM vocabulary_items v
          WHERE v.user_id = ${userId}
            AND v.learning_profile_id = ${learningProfileId}
            AND v.corpus_sense_id = s.id
        )
      ORDER BY
        NULLIF(substring(r.release_key from 'batch-([0-9]+)'), '')::int ASC NULLS LAST,
        l.created_at ASC,
        l.id ASC,
        COALESCE((s.data->>'order')::int, 999999) ASC,
        s.id ASC
      LIMIT ${limit}
    `;

    return rows.map((row) => {
      const german = extractGerman(row.sense_data);
      return {
        senseId: row.sense_id,
        releaseId: row.release_id,
        selectedGlossId: row.gloss_id,
        term: row.lemma,
        meaning: row.meaning,
        article: german.article,
        exampleText:
          typeof row.example_text === "string" &&
          row.example_text.trim().length > 0 &&
          !isPlaceholderExample(row.example_text)
            ? row.example_text
            : null,
      };
    });
  }
}

/** Pull the article from a sense's stored data.attributes.german, if present. */
function extractGerman(senseData: unknown): { article: string | null } {
  if (senseData && typeof senseData === "object") {
    const attributes = (senseData as { attributes?: unknown }).attributes;
    if (attributes && typeof attributes === "object") {
      const german = (attributes as { german?: unknown }).german;
      if (german && typeof german === "object") {
        const article = (german as { article?: unknown }).article;
        if (typeof article === "string" && article.trim().length > 0) {
          return { article: article.trim() };
        }
      }
    }
  }
  return { article: null };
}
