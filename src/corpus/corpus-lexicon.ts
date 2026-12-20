import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Reads the project's LOCAL corpus seed releases (data/corpus/seeds/*) and turns
 * each lexeme into a simple term -> meaning pair for a requested language pair.
 *
 * Why local, not the remote release repo: the upstream corpus release repository
 * (git.caja-pasatiempos.com) is private and requires authentication we do not
 * have here, so its API returns 403. The committed de-ko canary seed is the
 * available, checksum-fixed source and is used instead.
 *
 * IMPORTANT — quality boundary: seed glosses are `quality.status: "research-only"`
 * and carry `external-human-review-required-before-user-display`. Surfacing them
 * to a user therefore requires an explicit opt-in by the caller. This loader only
 * READS and normalizes the data; the decision to display is made upstream.
 */

export type CorpusLexeme = {
  releaseId: string;
  senseId: string;
  selectedGlossId: string;
  /** The word in the target (learning) language, e.g. German "Apfel". */
  term: string;
  /** The gloss text in the explanation language, e.g. Korean "사과". */
  meaning: string;
  /** Optional grammatical article (e.g. German "der"/"die"/"das"). */
  article?: string | null;
  /** Optional example sentence in the target language. */
  exampleText?: string | null;
  targetLanguage: string;
  explanationLanguage: string;
  /** True when any gloss/sense is flagged as not yet human-reviewed. */
  researchOnly: boolean;
};

type RawGloss = {
  id?: string;
  senseId?: string;
  language?: string;
  text?: string;
};

type RawExample = {
  id?: string;
  language?: string;
  text?: string;
  senseIds?: string[];
};

type RawSense = {
  id?: string;
  order?: number;
  glossIds?: string[];
  exampleIds?: string[];
  attributes?: {
    german?: {
      article?: string;
    };
  };
};

type RawLexeme = {
  recordType?: string;
  releaseId?: string;
  language?: string;
  lemma?: { text?: string };
  senses?: RawSense[];
  glosses?: RawGloss[];
  examples?: RawExample[];
  quality?: { status?: string; reasonCodes?: string[] };
};

const DEFAULT_SEEDS_DIR = join(process.cwd(), "data", "corpus", "seeds");
const DEFAULT_DOWNLOADS_DIR = join(process.cwd(), "data", "corpus", "downloads");

/**
 * Load and normalize all lexemes for a given (target, explanation) language pair
 * from local seed releases. Returns at most one pair per lexeme (first sense with
 * a matching-language gloss). Empty array when no local corpus matches.
 *
 * Searches both the committed seeds dir and the git-ignored downloads dir (where
 * `scripts/fetch-corpus-release.mjs` places releases pulled with CORPUS_TOKEN),
 * unless an explicit `seedsDir` is provided (tests).
 */
export function loadCorpusLexemes(input: {
  targetLanguage: string;
  explanationLanguage: string;
  seedsDir?: string;
  /** Extra directories to search in addition to the default seeds dir. */
  extraDirs?: string[];
}): CorpusLexeme[] {
  const searchDirs =
    input.seedsDir !== undefined
      ? [input.seedsDir]
      : [DEFAULT_SEEDS_DIR, DEFAULT_DOWNLOADS_DIR, ...(input.extraDirs ?? [])];
  const target = input.targetLanguage.toLowerCase();
  const explanation = input.explanationLanguage.toLowerCase();

  const files = searchDirs.flatMap((dir) => findRecordFiles(dir));
  const results: CorpusLexeme[] = [];
  const seenTerms = new Set<string>();

  for (const file of files) {
    let content: string;
    try {
      content = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (trimmed.length === 0) continue;
      let record: RawLexeme;
      try {
        record = JSON.parse(trimmed) as RawLexeme;
      } catch {
        continue;
      }
      if (record.recordType !== "lexeme") continue;
      if ((record.language ?? "").toLowerCase() !== target) continue;
      const term = record.lemma?.text?.trim();
      if (!term) continue;

      const glossesById = new Map<string, RawGloss>();
      for (const gloss of record.glosses ?? []) {
        if (gloss.id) glossesById.set(gloss.id, gloss);
      }

      const examplesById = new Map<string, RawExample>();
      for (const example of record.examples ?? []) {
        if (example.id) examplesById.set(example.id, example);
      }

      // Prefer a gloss reachable from the first-ordered sense; fall back to any
      // gloss in the explanation language.
      const orderedSenses = [...(record.senses ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      let matched: { gloss: RawGloss; senseId: string; sense: RawSense | null } | null = null;
      for (const sense of orderedSenses) {
        for (const glossId of sense.glossIds ?? []) {
          const gloss = glossesById.get(glossId);
          if (gloss && (gloss.language ?? "").toLowerCase() === explanation && gloss.text?.trim()) {
            matched = { gloss, senseId: sense.id ?? glossId, sense };
            break;
          }
        }
        if (matched) break;
      }
      if (!matched) {
        for (const gloss of record.glosses ?? []) {
          if ((gloss.language ?? "").toLowerCase() === explanation && gloss.text?.trim()) {
            const sense = gloss.senseId ? orderedSenses.find((s) => s.id === gloss.senseId) ?? null : null;
            matched = { gloss, senseId: gloss.senseId ?? gloss.id ?? term, sense };
            break;
          }
        }
      }
      if (!matched) continue;

      const meaning = matched.gloss.text!.trim();
      const key = `${term.toLowerCase()}::${meaning}`;
      if (seenTerms.has(key)) continue;
      seenTerms.add(key);

      const rawArticle = matched.sense?.attributes?.german?.article;
      const article = typeof rawArticle === "string" && rawArticle.trim().length > 0 ? rawArticle.trim() : null;
      const exampleText = resolveExampleText({
        sense: matched.sense,
        senseId: matched.senseId,
        examplesById,
        examples: record.examples ?? [],
        targetLanguage: target,
      });

      const researchOnly =
        (record.quality?.status ?? "").toLowerCase() === "research-only" ||
        (record.quality?.reasonCodes ?? []).some((code) =>
          code.includes("external-human-review-required"),
        );

      results.push({
        releaseId: record.releaseId ?? "unknown-release",
        senseId: matched.senseId,
        selectedGlossId: matched.gloss.id ?? matched.senseId,
        term,
        meaning,
        article,
        exampleText,
        targetLanguage: target,
        explanationLanguage: explanation,
        researchOnly,
      });
    }
  }

  return results;
}

function resolveExampleText(input: {
  sense: RawSense | null;
  senseId: string;
  examplesById: Map<string, RawExample>;
  examples: RawExample[];
  targetLanguage: string;
}): string | null {
  for (const exampleId of input.sense?.exampleIds ?? []) {
    const example = input.examplesById.get(exampleId);
    if (example && (example.language ?? "").toLowerCase() === input.targetLanguage && example.text?.trim()) {
      return example.text.trim();
    }
  }
  for (const example of input.examples) {
    if (
      Array.isArray(example.senseIds) &&
      example.senseIds.includes(input.senseId) &&
      (example.language ?? "").toLowerCase() === input.targetLanguage &&
      example.text?.trim()
    ) {
      return example.text.trim();
    }
  }
  return null;
}

/** True when at least one local corpus lexeme exists for the language pair. */
export function corpusPairAvailable(input: {
  targetLanguage: string;
  explanationLanguage: string;
  seedsDir?: string;
  extraDirs?: string[];
}): boolean {
  return loadCorpusLexemes(input).length > 0;
}

function findRecordFiles(seedsDir: string): string[] {
  let entries: string[];
  try {
    entries = readdirSync(seedsDir);
  } catch {
    return [];
  }
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(seedsDir, entry);
    let isDir = false;
    try {
      isDir = statSync(full).isDirectory();
    } catch {
      continue;
    }
    if (isDir) {
      const candidate = join(full, "records.jsonl");
      try {
        if (statSync(candidate).isFile()) files.push(candidate);
      } catch {
        // no records.jsonl in this dir; skip
      }
    } else if (entry.endsWith(".jsonl")) {
      files.push(full);
    }
  }
  return files;
}
