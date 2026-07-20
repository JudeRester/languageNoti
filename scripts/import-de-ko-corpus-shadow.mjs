#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { auditSeed, defaultSeedRoot } from "./audit-de-ko-corpus-seed.mjs";

function sha256(value) { return createHash("sha256").update(value).digest("hex"); }
async function readJson(file) { return JSON.parse(await readFile(file, "utf8")); }
async function readJsonLines(file) {
  return (await readFile(file, "utf8")).split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
}

export function assertReleaseChecksum(existing, expected) {
  if (existing && existing.artifactSha256 !== expected) {
    throw new Error(
      "Immutable corpus release checksum mismatch for " + existing.releaseKey +
      ": database=" + existing.artifactSha256 + ", seed=" + expected
    );
  }
}

function recordHash(record) { return sha256(JSON.stringify(record)); }

export function prepareShadowRows(record) {
  const lexemeCefr = null;
  const senses = record.senses.map((sense) => {
    const englishGloss = record.glosses.find((gloss) => gloss.senseId === sense.id && gloss.language === "en");
    const cefr = record.cefrAnnotations.find((annotation) => annotation.target?.id === sense.id);
    return {
      stableId: sense.id,
      definition: englishGloss?.text || null,
      usageLabels: sense.usageLabels,
      // D-07: a derived project estimate is provenance, not a display-safe CEFR value.
      // Keep the complete annotation below, but never populate the shadow display column.
      cefrLevel: null,
      data: {
        order: sense.order,
        sourceSenseIds: sense.sourceSenseIds,
        provenanceRefs: sense.provenanceRefs,
        attributes: sense.attributes,
        cefrAnnotation: cefr,
        recordSha256: recordHash({ sense, cefr })
      },
      glosses: record.glosses.filter((gloss) => gloss.senseId === sense.id).map((gloss) => ({
        language: gloss.language,
        text: gloss.text,
        reviewStatus: "unreviewed",
        provenance: {
          sourceReviewStatus: gloss.reviewStatus,
          method: gloss.method,
          provenanceRefs: gloss.provenanceRefs,
          translation: gloss.translation,
          attributes: gloss.attributes,
          recordSha256: recordHash(gloss)
        }
      })),
      examples: record.examples.filter((example) => example.senseIds.includes(sense.id)).map((example) => ({
        language: example.language,
        text: example.text,
        contentKind: example.contentKind === "generated" ? "generated" : "original",
        reviewStatus: "unreviewed",
        provenance: {
          sourceContentKind: example.contentKind,
          sourceReviewStatus: example.reviewStatus,
          provenanceRefs: example.provenanceRefs,
          pii: example.pii,
          attributes: example.attributes,
          recordSha256: recordHash(example)
        }
      }))
    };
  });
  return {
    stableId: record.lexemeId,
    language: record.language,
    lemma: record.lemma.text,
    normalizedLemma: record.lemma.normalized,
    partOfSpeech: record.partOfSpeech.value,
    cefrLevel: lexemeCefr,
    data: {
      revisionId: record.revisionId,
      normalizationVersion: record.lemma.normalizationVersion,
      forms: record.forms,
      provenance: record.provenance,
      quality: record.quality,
      legacyIds: record.legacyIds,
      attributes: record.attributes,
      recordSha256: recordHash(record)
    },
    senses
  };
}

async function load(seedRoot) {
  const audit = await auditSeed(seedRoot);
  const [releaseManifest, records, manifestBytes] = await Promise.all([
    readJson(path.join(seedRoot, "release-manifest.json")),
    readJsonLines(path.join(seedRoot, "records.jsonl")),
    readFile(path.join(seedRoot, "release-manifest.json"))
  ]);
  return { audit, releaseManifest, records, manifestSha256: sha256(manifestBytes) };
}

async function importShadow(prisma, loaded) {
  const { audit, releaseManifest, records, manifestSha256 } = loaded;
  return prisma.$transaction(async (tx) => {
    let release = await tx.corpusRelease.findUnique({ where: { releaseKey: releaseManifest.releaseId } });
    assertReleaseChecksum(release, audit.artifactSha256);
    let releaseInserted = 0;
    if (!release) {
      release = await tx.corpusRelease.create({
        data: {
          releaseKey: releaseManifest.releaseId,
          language: releaseManifest.language,
          schemaVersion: releaseManifest.recordSchemaVersion,
          policyVersion: releaseManifest.policyVersion,
          status: "shadow",
          licenseSpdx: audit.license,
          sourceUrl: "https://kaikki.org/dictionary/German/index.html",
          artifactSha256: audit.artifactSha256,
          manifest: { ...releaseManifest, manifestSha256 }
        }
      });
      releaseInserted = 1;
    } else {
      const storedManifestHash = release.manifest?.manifestSha256;
      if (storedManifestHash && storedManifestHash !== manifestSha256) {
        throw new Error(
          "Immutable corpus release manifest checksum mismatch for " + release.releaseKey +
          ": database=" + storedManifestHash + ", seed=" + manifestSha256
        );
      }
      if (release.status !== "shadow") {
        throw new Error("Importer only accepts a shadow release; found status=" + release.status);
      }
    }

    const counts = { releaseInserted, lexemesInserted: 0, sensesInserted: 0, glossesInserted: 0, examplesInserted: 0, skipped: 0 };
    for (const sourceRecord of records) {
      const row = prepareShadowRows(sourceRecord);
      let lexeme = await tx.corpusLexeme.findUnique({
        where: { releaseId_stableId: { releaseId: release.id, stableId: row.stableId } }
      });
      if (lexeme) {
        if (lexeme.data?.recordSha256 !== row.data.recordSha256) {
          throw new Error("Immutable lexeme checksum mismatch: " + row.stableId);
        }
        counts.skipped += 1;
      } else {
        lexeme = await tx.corpusLexeme.create({
          data: {
            releaseId: release.id, stableId: row.stableId, language: row.language, lemma: row.lemma,
            normalizedLemma: row.normalizedLemma, partOfSpeech: row.partOfSpeech, cefrLevel: row.cefrLevel, data: row.data
          }
        });
        counts.lexemesInserted += 1;
      }

      for (const sourceSense of row.senses) {
        let sense = await tx.corpusSense.findUnique({
          where: { lexemeId_stableId: { lexemeId: lexeme.id, stableId: sourceSense.stableId } }
        });
        if (sense) {
          if (sense.data?.recordSha256 !== sourceSense.data.recordSha256) {
            throw new Error("Immutable sense checksum mismatch: " + sourceSense.stableId);
          }
          counts.skipped += 1;
        } else {
          sense = await tx.corpusSense.create({
            data: {
              lexemeId: lexeme.id, stableId: sourceSense.stableId, definition: sourceSense.definition,
              usageLabels: sourceSense.usageLabels, cefrLevel: sourceSense.cefrLevel, data: sourceSense.data
            }
          });
          counts.sensesInserted += 1;
        }

        for (const gloss of sourceSense.glosses) {
          const existing = await tx.corpusGloss.findUnique({
            where: { senseId_language_text: { senseId: sense.id, language: gloss.language, text: gloss.text } }
          });
          if (existing) {
            if (existing.provenance?.recordSha256 !== gloss.provenance.recordSha256 || existing.reviewStatus !== "unreviewed") {
              throw new Error("Immutable gloss mismatch: " + sourceSense.stableId + ":" + gloss.language);
            }
            counts.skipped += 1;
          } else {
            await tx.corpusGloss.create({ data: { senseId: sense.id, ...gloss } });
            counts.glossesInserted += 1;
          }
        }
        for (const example of sourceSense.examples) {
          const existing = await tx.corpusExample.findFirst({
            where: { senseId: sense.id, language: example.language, text: example.text }
          });
          if (existing) {
            if (
              existing.provenance?.recordSha256 !== example.provenance.recordSha256 ||
              existing.reviewStatus !== "unreviewed" ||
              existing.contentKind !== example.contentKind
            ) {
              throw new Error("Immutable example mismatch: " + sourceSense.stableId);
            }
            counts.skipped += 1;
          } else {
            await tx.corpusExample.create({ data: { senseId: sense.id, ...example } });
            counts.examplesInserted += 1;
          }
        }
      }
    }
    return { releaseKey: release.releaseKey, artifactSha256: release.artifactSha256, status: release.status, ...counts };
  }, { timeout: 60_000 });
}

export async function runImport({ seedRoot = defaultSeedRoot, apply = false } = {}) {
  const loaded = await load(seedRoot);
  if (!apply) {
    return {
      mode: "dry-run", wouldImport: true, databaseWrites: 0, ...loaded.audit,
      seedReleaseStatus: loaded.audit.releaseStatus, releaseStatus: "shadow"
    };
  }
  if (!process.env.DATABASE_URL && process.env.PSQL_DATABASE_URL) process.env.DATABASE_URL = process.env.PSQL_DATABASE_URL;
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for --apply");
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  try { return { mode: "apply", ...(await importShadow(prisma, loaded)) }; }
  finally { await prisma.$disconnect(); }
}

async function cli() {
  const apply = process.argv.includes("--apply");
  const rootFlag = process.argv.indexOf("--seed-root");
  const seedRoot = rootFlag >= 0 ? path.resolve(process.argv[rootFlag + 1]) : defaultSeedRoot;
  const result = await runImport({ seedRoot, apply });
  console.log(apply ? "German-Korean corpus shadow import completed." : "German-Korean corpus shadow dry-run passed.");
  console.log(JSON.stringify(result, null, 2));
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  cli().catch((error) => { console.error("German-Korean corpus shadow import failed:"); console.error(error.message || error); process.exitCode = 1; });
}
