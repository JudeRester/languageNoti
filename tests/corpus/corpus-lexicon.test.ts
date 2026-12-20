import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { corpusPairAvailable, loadCorpusLexemes } from "../../src/corpus/corpus-lexicon.js";

const CANARY_SEED_DIR = join(process.cwd(), "data", "corpus", "seeds");

describe("corpus lexicon loader", () => {
  it("loads de->ko term/meaning pairs and target-language examples from the committed canary seed", () => {
    const lexemes = loadCorpusLexemes({
      targetLanguage: "de",
      explanationLanguage: "ko",
      seedsDir: CANARY_SEED_DIR,
    });
    expect(lexemes.length).toBeGreaterThan(0);
    for (const lexeme of lexemes) {
      expect(lexeme.term.length).toBeGreaterThan(0);
      expect(lexeme.meaning.length).toBeGreaterThan(0);
      expect(lexeme.exampleText?.length ?? 0).toBeGreaterThan(0);
      expect(lexeme.targetLanguage).toBe("de");
      expect(lexeme.explanationLanguage).toBe("ko");
      // The committed seed is research-only and must be flagged as such.
      expect(lexeme.researchOnly).toBe(true);
      expect(lexeme.releaseId).toContain("de-ko");
    }
    // Sanity: at least one recognizable German lemma is present with its example.
    const bank = lexemes.find((l) => l.term === "Bank");
    expect(bank).toBeDefined();
    expect(bank?.exampleText).toContain("Bank");
  });

  it("extracts German article and sense-linked example text from v2 seed records", () => {
    const dir = mkdtempSync(join(tmpdir(), "langti-lexicon-"));
    try {
      const record = {
        recordType: "lexeme",
        releaseId: "test-pilot-2026-12-20.1",
        language: "de",
        lemma: { text: "Tisch" },
        senses: [
          {
            id: "s1",
            order: 1,
            glossIds: ["g-ko"],
            exampleIds: ["ex-de"],
            attributes: { german: { gender: "masculine", article: "der" } },
          },
        ],
        glosses: [{ id: "g-ko", senseId: "s1", language: "ko", text: "식탁, 테이블" }],
        examples: [{ id: "ex-de", language: "de", text: "Die ganze Familie sitzt am Tisch.", senseIds: ["s1"] }],
        quality: { status: "research-only" },
      };
      writeFileSync(join(dir, "records.jsonl"), JSON.stringify(record) + "\n", "utf8");

      const lexemes = loadCorpusLexemes({
        targetLanguage: "de",
        explanationLanguage: "ko",
        seedsDir: dir,
      });
      expect(lexemes).toHaveLength(1);
      expect(lexemes[0]).toMatchObject({
        term: "Tisch",
        meaning: "식탁, 테이블",
        article: "der",
        exampleText: "Die ganze Familie sitzt am Tisch.",
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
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
