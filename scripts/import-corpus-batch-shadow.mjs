#!/usr/bin/env node

/**
 * Shadow-import a downloaded corpus LEARNING-BATCH release into the reference
 * corpus_* tables (corpus_releases / corpus_lexemes / corpus_senses /
 * corpus_glosses / corpus_examples) as an immutable `shadow` release.
 *
 * This is the reference-corpus path: the words live here as a browsable/exposable
 * reference. Only words a user actually studies get recorded into their personal
 * vocabulary_items later (with corpus provenance) — nothing is copied into a user
 * vocabulary here.
 *
 * Why not reuse import-de-ko-corpus-shadow.mjs directly? That importer's audit
 * (audit-de-ko-corpus-seed.mjs) is specific to the hand-curated de-ko CANARY seed
 * (curation.json schema, exactly-30 senses, "프로젝트 추정" labels, etc.). Batch
 * releases share the same v2 RECORD schema but not those canary-only sidecars, so
 * this importer validates only the essential invariants and reuses prepareShadowRows.
 *
 * Usage:
 *   DATABASE_URL=... node scripts/import-corpus-batch-shadow.mjs --release-dir <dir> [--apply]
 *   DATABASE_URL=... node scripts/import-corpus-batch-shadow.mjs --all [--apply]   # every downloaded release
 */

import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { prepareShadowRows } from "./import-de-ko-corpus-shadow.mjs";
import { validateRecordExamples } from "./corpus-example-contract.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const downloadsRoot = path.join(repoRoot, "data", "corpus", "downloads");

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}
async function readJson(file) {
  return JSON.parse(await readFile(file, "utf8"));
}
async function readJsonLines(file) {
  return (await readFile(file, "utf8")).split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
}

/** Validate only the invariants that make a batch release safe to shadow-import. */
export function validateBatchRelease(releaseManifest, records) {
  if (releaseManifest.recordSchemaVersion !== "2.0.0" && releaseManifest.schemaVersion !== "2.0.0") {
    throw new Error(`Unexpected release schema (need 2.0.0): ${releaseManifest.releaseId}`);
  }
  if (records.length === 0) {
    throw new Error(`Release ${releaseManifest.releaseId} has no records.`);
  }
  for (const record of records) {
    if (record.recordType !== "lexeme") throw new Error("non-lexeme record present");
    if (record.schemaVersion !== "2.0.0") throw new Error(`${record.revisionId}: record schema must be 2.0.0`);
    if ((record.quality?.status ?? "") !== "research-only") {
      throw new Error(`${record.revisionId}: only research-only releases may be shadow-imported`);
    }
    if (record.attributes?.projectReview?.externalHumanReview === true) {
      throw new Error(`${record.revisionId}: refusing a release claiming external human review`);
    }
    validateRecordExamples(record);
  }
}

async function loadRelease(releaseDir) {
  const recordsPath = path.join(releaseDir, "records.jsonl");
  const manifestPath = path.join(releaseDir, "release-manifest.json");
  const [releaseManifest, records, recordBytes] = await Promise.all([
    readJson(manifestPath),
    readJsonLines(recordsPath),
    readFile(recordsPath),
  ]);
  validateBatchRelease(releaseManifest, records);
  return { releaseManifest, records, artifactSha256: sha256(recordBytes) };
}

/**
 * Derive a wordfreq rank for a lexeme. The corpus is built wordfreq-descending:
 * lower batch number = more frequent, and within a batch the file order is the
 * frequency order. So rank = batchNumber * 100000 + inFileIndex gives a stable
 * ascending key where SMALLER = MORE FREQUENT. Releases without a parseable batch
 * number fall back to a large base so they sort after numbered batches.
 */
export function deriveFrequencyRank(releaseKey, inFileIndex) {
  const match = /batch-(\d+)/.exec(releaseKey ?? "");
  const batchNumber = match ? Number(match[1]) : 9999;
  return batchNumber * 100000 + inFileIndex;
}

async function importRelease(prisma, loaded) {
  const { releaseManifest, records, artifactSha256 } = loaded;
  return prisma.$transaction(
    async (tx) => {
      let release = await tx.corpusRelease.findUnique({ where: { releaseKey: releaseManifest.releaseId } });
      if (release && release.artifactSha256 !== artifactSha256) {
        throw new Error(
          `Immutable release checksum mismatch for ${release.releaseKey}: db=${release.artifactSha256} file=${artifactSha256}`,
        );
      }
      const counts = { releaseInserted: 0, lexemesInserted: 0, sensesInserted: 0, glossesInserted: 0, examplesInserted: 0, skipped: 0 };
      if (!release) {
        release = await tx.corpusRelease.create({
          data: {
            releaseKey: releaseManifest.releaseId,
            language: releaseManifest.language ?? records[0]?.language ?? "de",
            schemaVersion: releaseManifest.recordSchemaVersion ?? "2.0.0",
            policyVersion: releaseManifest.policyVersion ?? "unknown",
            status: "shadow",
            licenseSpdx: releaseManifest.licenseBundle?.outputLicense ?? "CC-BY-SA-4.0",
            sourceUrl: "https://kaikki.org/dictionary/German/index.html",
            artifactSha256,
            manifest: releaseManifest,
          },
        });
        counts.releaseInserted = 1;
      } else if (release.status !== "shadow") {
        throw new Error(`Importer only accepts a shadow release; found status=${release.status}`);
      }

      for (const sourceRecord of records) {
        const row = prepareShadowRows(sourceRecord);
        const inFileIndex = records.indexOf(sourceRecord);
        const frequencyRank = deriveFrequencyRank(release.releaseKey, inFileIndex);
        let lexeme = await tx.corpusLexeme.findUnique({
          where: { releaseId_stableId: { releaseId: release.id, stableId: row.stableId } },
        });
        if (lexeme) {
          counts.skipped += 1;
        } else {
          lexeme = await tx.corpusLexeme.create({
            data: {
              releaseId: release.id, stableId: row.stableId, language: row.language, lemma: row.lemma,
              normalizedLemma: row.normalizedLemma, partOfSpeech: row.partOfSpeech, cefrLevel: row.cefrLevel,
              data: { ...row.data, frequencyRank },
            },
          });
          counts.lexemesInserted += 1;
        }
        for (const sourceSense of row.senses) {
          let sense = await tx.corpusSense.findUnique({
            where: { lexemeId_stableId: { lexemeId: lexeme.id, stableId: sourceSense.stableId } },
          });
          if (sense) {
            counts.skipped += 1;
          } else {
            sense = await tx.corpusSense.create({
              data: {
                lexemeId: lexeme.id, stableId: sourceSense.stableId, definition: sourceSense.definition,
                usageLabels: sourceSense.usageLabels, cefrLevel: sourceSense.cefrLevel, data: sourceSense.data,
              },
            });
            counts.sensesInserted += 1;
          }
          for (const gloss of sourceSense.glosses) {
            const existing = await tx.corpusGloss.findUnique({
              where: { senseId_language_text: { senseId: sense.id, language: gloss.language, text: gloss.text } },
            });
            if (existing) {
              counts.skipped += 1;
            } else {
              await tx.corpusGloss.create({ data: { senseId: sense.id, ...gloss } });
              counts.glossesInserted += 1;
            }
          }
          for (const example of sourceSense.examples) {
            const existing = await tx.corpusExample.findFirst({
              where: { senseId: sense.id, language: example.language, text: example.text },
            });
            if (existing) {
              counts.skipped += 1;
            } else {
              await tx.corpusExample.create({ data: { senseId: sense.id, ...example } });
              counts.examplesInserted += 1;
            }
          }
        }
      }
      return { releaseKey: release.releaseKey, artifactSha256: release.artifactSha256, status: release.status, ...counts };
    },
    { timeout: 300_000 },
  );
}

export async function runBatchImport({ releaseDir, all = false, apply = false } = {}) {
  const dirs = all ? await listDownloadedReleases() : [releaseDir];
  if (dirs.length === 0 || (!all && !releaseDir)) {
    throw new Error("Provide --release-dir <dir> or --all.");
  }
  if (!apply) {
    const previews = [];
    for (const dir of dirs) {
      const loaded = await loadRelease(dir);
      previews.push({ release: loaded.releaseManifest.releaseId, records: loaded.records.length, artifactSha256: loaded.artifactSha256 });
    }
    return { mode: "dry-run", releases: previews };
  }
  if (!process.env.DATABASE_URL && process.env.PSQL_DATABASE_URL) process.env.DATABASE_URL = process.env.PSQL_DATABASE_URL;
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for --apply");
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  try {
    const results = [];
    for (const dir of dirs) {
      const loaded = await loadRelease(dir);
      results.push(await importRelease(prisma, loaded));
    }
    return { mode: "apply", releases: results };
  } finally {
    await prisma.$disconnect();
  }
}

async function listDownloadedReleases() {
  if (!existsSync(downloadsRoot)) return [];
  const entries = await readdir(downloadsRoot, { withFileTypes: true });
  return entries
    .filter((e) => e.isDirectory())
    .map((e) => path.join(downloadsRoot, e.name))
    .filter((dir) => existsSync(path.join(dir, "records.jsonl")))
    .sort();
}

async function cli() {
  const apply = process.argv.includes("--apply");
  const all = process.argv.includes("--all");
  const dirFlag = process.argv.indexOf("--release-dir");
  const releaseDir = dirFlag >= 0 ? path.resolve(process.argv[dirFlag + 1]) : undefined;
  const result = await runBatchImport({ releaseDir, all, apply });
  console.log(apply ? "Corpus batch shadow import completed." : "Corpus batch shadow dry-run passed.");
  console.log(JSON.stringify(result, null, 2));
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  cli().catch((error) => {
    console.error("Corpus batch shadow import failed:");
    console.error(error.message || error);
    process.exitCode = 1;
  });
}
