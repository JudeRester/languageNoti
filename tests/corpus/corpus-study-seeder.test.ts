import { describe, expect, it } from "vitest";
import { CorpusStudySeeder } from "../../src/corpus/corpus-study-seeder.js";
import type { CorpusCandidate, CorpusExposureSource } from "../../src/corpus/corpus-exposure-source.js";
import { InMemoryUserRepository, InMemoryVocabularyRepository } from "../../src/repositories/in-memory-repositories.js";

/** A fake corpus source returning a fixed, wordfreq-ordered candidate list. */
class FakeSource {
  constructor(private readonly all: CorpusCandidate[]) {}
  async listTopUnseenCandidates(input: {
    userId: string;
    learningProfileId: string;
    targetLanguage: string;
    explanationLanguage: string;
    limit: number;
  }): Promise<CorpusCandidate[]> {
    return this.all.slice(0, input.limit);
  }
}

const candidates: CorpusCandidate[] = [
  { senseId: "s1", releaseId: "r1", selectedGlossId: "g1", term: "Apfel", meaning: "사과", article: "der", exampleText: "Der Apfel ist rot." },
  { senseId: "s2", releaseId: "r1", selectedGlossId: "g2", term: "Birne", meaning: "배", article: "die", exampleText: null },
  { senseId: "s3", releaseId: "r1", selectedGlossId: "g3", term: "Haus", meaning: "집", article: "das", exampleText: null },
];

async function setup() {
  const vocabulary = new InMemoryVocabularyRepository();
  const users = new InMemoryUserRepository(vocabulary);
  const ensured = await users.ensureUserWithSettings({ telegramUserId: "1", username: "u", firstName: "U" });
  const profile = await users.ensureLearningProfile(ensured.user.id, {
    targetLanguage: "de",
    explanationLanguage: "ko",
  });
  return { vocabulary, users, userId: ensured.user.id, profileId: profile.id };
}

describe("CorpusStudySeeder", () => {
  it("records only the requested count of top corpus candidates with provenance and article", async () => {
    const { vocabulary, userId, profileId } = await setup();
    const seeder = new CorpusStudySeeder(new FakeSource(candidates) as unknown as CorpusExposureSource, vocabulary);

    const result = await seeder.seedForPlanning({
      userId,
      learningProfileId: profileId,
      targetLanguage: "de",
      explanationLanguage: "ko",
      count: 2,
    });

    expect(result.recorded).toBe(2);
    const list = await vocabulary.listActiveVocabulary(userId, 20, profileId);
    expect(list.map((v) => v.term)).toEqual(["Apfel", "Birne"]);
    expect(list[0]?.article).toBe("der");
    expect(list[0]?.exampleText).toBe("Der Apfel ist rot.");
    expect(list[0]?.sourceType).toBe("corpus");
    expect(list[0]?.corpusSenseId).toBe("s1");
    expect(list[0]?.selectedGlossId).toBe("g1");
  });

  it("is idempotent — re-seeding the same candidates records nothing new", async () => {
    const { vocabulary, userId, profileId } = await setup();
    const seeder = new CorpusStudySeeder(new FakeSource(candidates) as unknown as CorpusExposureSource, vocabulary);
    const args = { userId, learningProfileId: profileId, targetLanguage: "de", explanationLanguage: "ko", count: 2 };

    const first = await seeder.seedForPlanning(args);
    const second = await seeder.seedForPlanning(args);

    expect(first.recorded).toBe(2);
    expect(second.recorded).toBe(0);
    const list = await vocabulary.listActiveVocabulary(userId, 20, profileId);
    expect(list).toHaveLength(2);
  });

  it("records nothing when count is zero", async () => {
    const { vocabulary, userId, profileId } = await setup();
    const seeder = new CorpusStudySeeder(new FakeSource(candidates) as unknown as CorpusExposureSource, vocabulary);
    const result = await seeder.seedForPlanning({
      userId,
      learningProfileId: profileId,
      targetLanguage: "de",
      explanationLanguage: "ko",
      count: 0,
    });
    expect(result.recorded).toBe(0);
  });
});
