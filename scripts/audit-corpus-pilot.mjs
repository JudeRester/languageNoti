#!/usr/bin/env node

import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const corpusRoot = path.join(repoRoot, "data", "corpus");
const rawRoot = path.join(corpusRoot, "raw");
const outputRoot = path.join(corpusRoot, "derived", "pilot-v1");
const failures = [];

function fail(message) {
  failures.push(message);
}

async function sha256(file) {
  const hash = createHash("sha256");
  const stream = createReadStream(file);
  for await (const chunk of stream) {
    hash.update(chunk);
  }
  return hash.digest("hex");
}

async function verifyChecksums() {
  const checksumPath = path.join(rawRoot, "CHECKSUMS.sha256");
  const lines = (await readFile(checksumPath, "utf8")).split(/\r?\n/).filter(Boolean);
  if (!lines.length) {
    fail("CHECKSUMS.sha256 is empty");
    return 0;
  }

  let verified = 0;
  for (const line of lines) {
    const match = line.match(/^([a-f0-9]{64})\s{2}(.+)$/);
    if (!match) {
      fail("Malformed checksum line: " + line);
      continue;
    }
    const actual = await sha256(path.join(rawRoot, match[2]));
    if (actual !== match[1]) {
      fail("Checksum mismatch: " + match[2]);
    } else {
      verified += 1;
    }
  }
  return verified;
}

async function visitJsonLines(file, visitor) {
  const input = createReadStream(file, { encoding: "utf8" });
  const lines = readline.createInterface({ input, crlfDelay: Infinity });
  let lineNumber = 0;
  for await (const line of lines) {
    lineNumber += 1;
    if (!line.trim()) {
      continue;
    }
    try {
      await visitor(JSON.parse(line), lineNumber);
    } catch (error) {
      fail(path.basename(file) + ":" + lineNumber + ": " + (error instanceof Error ? error.message : error));
    }
  }
}

function validateCefr(annotation, record, sourceMap) {
  if (!/^[ABC][12]\+?$/.test(annotation?.level || "")) {
    fail(record.id + ": invalid CEFR level");
  }
  if (!["lexeme", "sense", "example", "text"].includes(annotation?.scope)) {
    fail(record.id + ": invalid CEFR scope");
  }
  if (!["source", "mapped", "derived", "human"].includes(annotation?.method)) {
    fail(record.id + ": invalid CEFR method");
  }
  const source = sourceMap.get(annotation?.sourceId);
  if (!source || source.status !== "approved") {
    fail(record.id + ": CEFR annotation uses unapproved source " + annotation?.sourceId);
  }
  if (annotation?.method === "source" && source?.cefrGranularity && annotation.scope !== source.cefrGranularity) {
    fail(record.id + ": source CEFR scope disagrees with manifest");
  }
}

async function main() {
  await readFile(path.join(corpusRoot, "ATTRIBUTION.md"), "utf8");
  const manifest = JSON.parse(await readFile(path.join(corpusRoot, "sources.json"), "utf8"));
  const sourceMap = new Map(manifest.sources.map((source) => [source.id, source]));
  for (const source of manifest.sources.filter((candidate) => candidate.status === "approved")) {
    for (const right of ["commercialUse", "modification", "storage", "redistribution"]) {
      if (source.license?.[right] !== true) {
        fail(source.id + ": required right is not true: " + right);
      }
    }
    if (!source.license?.expression || !source.license?.terms) {
      fail(source.id + ": license expression or terms URL missing");
    }
  }

  const checksumFiles = await verifyChecksums();
  const stats = {
    checksumFiles,
    lexemes: { en: 0, de: 0, sv: 0 },
    senses: { en: 0, de: 0, sv: 0 },
    texts: { de: 0 },
    cefr: { lexeme: 0, sense: 0, example: 0, text: 0 },
    sourceIds: new Set()
  };

  await visitJsonLines(path.join(outputRoot, "lexemes.jsonl"), (record) => {
    if (record.schemaVersion !== "1.0.0" || record.recordType !== "lexeme") {
      fail((record.id || "unknown") + ": invalid lexeme envelope");
      return;
    }
    if (!record.id || !record.language || !record.lemma || !record.pos) {
      fail((record.id || "unknown") + ": required lexeme field missing");
    }
    for (const field of ["forms", "senses", "usageExamples", "cefr", "provenance"]) {
      if (!Array.isArray(record[field])) {
        fail(record.id + ": " + field + " must be an array");
      }
    }
    stats.lexemes[record.language] = (stats.lexemes[record.language] || 0) + 1;
    stats.senses[record.language] = (stats.senses[record.language] || 0) + (record.senses?.length || 0);

    for (const sense of record.senses || []) {
      if (!sense.id || !Array.isArray(sense.glosses) || !Array.isArray(sense.usageLabels) || !Array.isArray(sense.examples)) {
        fail(record.id + ": malformed sense");
      }
    }
    for (const annotation of record.cefr || []) {
      validateCefr(annotation, record, sourceMap);
      stats.cefr[annotation.scope] = (stats.cefr[annotation.scope] || 0) + 1;
      stats.sourceIds.add(annotation.sourceId);
    }
    for (const provenance of record.provenance || []) {
      if (!sourceMap.has(provenance.sourceId) || sourceMap.get(provenance.sourceId).status !== "approved") {
        fail(record.id + ": provenance uses unapproved source " + provenance.sourceId);
      }
      stats.sourceIds.add(provenance.sourceId);
    }
  });

  await visitJsonLines(path.join(outputRoot, "texts.jsonl"), (record) => {
    if (record.schemaVersion !== "1.0.0" || record.recordType !== "text" || !record.text) {
      fail((record.id || "unknown") + ": invalid text record");
      return;
    }
    stats.texts[record.language] = (stats.texts[record.language] || 0) + 1;
    for (const annotation of record.cefr || []) {
      validateCefr(annotation, record, sourceMap);
      stats.cefr[annotation.scope] = (stats.cefr[annotation.scope] || 0) + 1;
      stats.sourceIds.add(annotation.sourceId);
    }
    for (const provenance of record.provenance || []) {
      if (!sourceMap.has(provenance.sourceId) || sourceMap.get(provenance.sourceId).status !== "approved") {
        fail(record.id + ": provenance uses unapproved source " + provenance.sourceId);
      }
      stats.sourceIds.add(provenance.sourceId);
    }
  });

  if (!stats.lexemes.en || !stats.senses.en || !stats.cefr.lexeme) {
    fail("English must include sense-bearing lexemes with lexeme-scoped CEFR");
  }
  if (!stats.lexemes.de || !stats.senses.de) {
    fail("German is mandatory and must include sense-bearing lexemes");
  }
  if (!stats.texts.de || !stats.cefr.text) {
    fail("German is mandatory and must include CEFR-rated texts");
  }
  if (!stats.lexemes.sv) {
    fail("Swedish must exercise the shared lexeme model");
  }
  if (stats.cefr.sense !== 0) {
    fail("Pilot must not claim source-provided sense CEFR");
  }

  const printableStats = {
    ...stats,
    sourceIds: [...stats.sourceIds].sort()
  };
  if (failures.length) {
    console.error("Corpus audit failed:");
    for (const message of failures) {
      console.error("- " + message);
    }
    console.error(JSON.stringify(printableStats, null, 2));
    process.exitCode = 1;
    return;
  }

  console.log("Corpus audit passed.");
  console.log(JSON.stringify(printableStats, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
