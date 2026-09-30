import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { corpusPairAvailable, loadCorpusLexemes } from "../../src/corpus/corpus-lexicon.js";

const CANARY_SEED_DIR = join(process.cwd(), "data", "corpus", "seeds");

describe("corpus lexicon loader", () => {
  it("loads de->ko term/meaning pairs from the committed canary seed", () => {
    const lexemes = loadCorpusLexemes({
      targetLanguage: "de",
      explanationLanguage: "ko",
      seedsDir: CANARY_SEED_DIR,
    });
    expect(lexemes.length).toBeGreaterThan(0);
    for (const lexeme of lexemes) {
      expect(lexeme.term.length).toBeGreaterThan(0);
      expect(lexeme.meaning.length).toBeGreaterThan(0);
      expect(lexeme.targetLanguage).toBe("de");
      expect(lexeme.explanationLanguage).toBe("ko");
      // The committed seed is research-only and must be flagged as such.
      expect(lexeme.researchOnly).toBe(true);
      expect(lexeme.releaseId).toContain("de-ko");
    }
    // Sanity: at least one recognizable German lemma is present.
    const terms = lexemes.map((l) => l.term);
    expect(terms).toContain("Bank");
  });

  it("loads pairs from the default search (committed seeds plus any downloaded releases)", () => {
    // Uses the default dirs; downloaded releases (git-ignored) may add more pairs
    // but at minimum the committed canary seed is present.
    const lexemes = loadCorpusLexemes({ targetLanguage: "de", explanationLanguage: "ko" });
    expect(lexemes.length).toBeGreaterThan(0);
    expect(lexemes.map((l) => l.term)).toContain("Bank");
    for (const lexeme of lexemes) {
      expect(lexeme.term.length).toBeGreaterThan(0);
      expect(lexeme.meaning.length).toBeGreaterThan(0);
    }
  });

  it("reports availability for a present pair and absence for an unknown pair", () => {
    expect(corpusPairAvailable({ targetLanguage: "de", explanationLanguage: "ko" })).toBe(true);
    expect(corpusPairAvailable({ targetLanguage: "xx", explanationLanguage: "yy" })).toBe(false);
  });

  it("returns an empty list when the seeds directory does not exist", () => {
    expect(
      loadCorpusLexemes({
        targetLanguage: "de",
        explanationLanguage: "ko",
        seedsDir: "/nonexistent/path/for/test",
      }),
    ).toEqual([]);
  });
});
