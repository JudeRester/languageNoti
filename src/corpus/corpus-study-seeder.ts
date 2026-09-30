import type { VocabularyRepository } from "../repositories/vocabulary-repository.js";
import type { CorpusExposureSource, CorpusCandidate } from "./corpus-exposure-source.js";

/**
 * Records the next highest-frequency corpus senses for a user as studied
 * vocabulary items (with corpus provenance + article), so the existing exposure
 * planner/sender can surface them. This is the "record only what gets studied"
 * step: it only ever materializes as many as are about to be exposed, drawing
 * from the wordfreq-ordered reference corpus. Idempotent — addVocabulary keys on
 * the corpus sense/gloss, so repeats are de-duplicated.
 */
export class CorpusStudySeeder {
  constructor(
    private readonly source: CorpusExposureSource,
    private readonly vocabulary: VocabularyRepository,
  ) {}

  /**
   * Ensure at least `desiredActiveCount` studied corpus words exist for the
   * profile by topping up from the corpus. Returns the number newly recorded.
   */
  async seedForPlanning(input: {
    userId: string;
    learningProfileId: string;
    targetLanguage: string;
    explanationLanguage: string;
    /** How many corpus words to record this planning cycle. */
    count: number;
  }): Promise<{ recorded: number; candidates: CorpusCandidate[] }> {
    if (input.count <= 0) {
      return { recorded: 0, candidates: [] };
    }
    const candidates = await this.source.listTopUnseenCandidates({
      userId: input.userId,
      learningProfileId: input.learningProfileId,
      targetLanguage: input.targetLanguage,
      explanationLanguage: input.explanationLanguage,
      limit: input.count,
    });
    let recorded = 0;
    for (const candidate of candidates) {
      const result = await this.vocabulary.addVocabulary({
        userId: input.userId,
        learningProfileId: input.learningProfileId,
        term: candidate.term,
        meaning: candidate.meaning,
        meaningLanguage: input.explanationLanguage,
        ...(candidate.article ? { article: candidate.article } : {}),
        ...(candidate.exampleText ? { exampleText: candidate.exampleText, exampleLanguage: input.targetLanguage } : {}),
        corpus: {
          releaseId: candidate.releaseId,
          senseId: candidate.senseId,
          selectedGlossId: candidate.selectedGlossId,
        },
      });
      if (result.status === "created" || result.status === "reactivated") {
        recorded += 1;
      }
    }
    return { recorded, candidates };
  }
}
