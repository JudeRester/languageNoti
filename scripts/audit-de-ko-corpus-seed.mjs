#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const defaultSeedRoot = path.join(repoRoot, "data", "corpus", "seeds", "de-ko-canary-v1");

function digest(value) { return createHash("sha256").update(value).digest("hex"); }
async function json(file) { return JSON.parse(await readFile(file, "utf8")); }
async function jsonLines(file) {
  return (await readFile(file, "utf8")).split(/\r?\n/).filter(Boolean).map((line, index) => {
    try { return JSON.parse(line); } catch (error) { throw new Error(path.basename(file) + ":" + (index + 1) + ": " + error.message); }
  });
}
function invariant(condition, message) { if (!condition) throw new Error(message); }
function unique(values, label) { invariant(new Set(values).size === values.length, "duplicate " + label); }
function approved(decisions) { return ["collect", "internalUse", "userDisplay", "redistribute"].every((stage) => decisions?.[stage]?.state === "approved"); }

export async function auditSeed(seedRoot = defaultSeedRoot) {
  const [curation, records, release, license, kaikkiSource, projectSource, attribution, recordBytes, licenseBytes, attributionBytes] = await Promise.all([
    json(path.join(seedRoot, "curation.json")), jsonLines(path.join(seedRoot, "records.jsonl")),
    json(path.join(seedRoot, "release-manifest.json")), json(path.join(seedRoot, "license-manifest.json")),
    json(path.join(seedRoot, "source-kaikki.json")), json(path.join(seedRoot, "source-project-curation.json")),
    readFile(path.join(seedRoot, "ATTRIBUTION.md"), "utf8"), readFile(path.join(seedRoot, "records.jsonl")),
    readFile(path.join(seedRoot, "license-manifest.json")), readFile(path.join(seedRoot, "ATTRIBUTION.md"))
  ]);

  invariant(curation.schemaVersion === "1.0.0", "curation schema version mismatch");
  invariant(curation.language === "de" && curation.glossLanguage === "ko", "seed must be de -> ko");
  invariant(curation.items.length >= 30, "seed must contain at least 30 curated senses");
  invariant(curation.review.externalHumanReview === false, "external human review must remain false");
  invariant(curation.review.status === "project-agent-curated-unreviewed", "project curation must remain explicitly unreviewed");
  unique(curation.items.map((item) => item.sourceSenseId), "curated source sense ID");
  for (const item of curation.items) {
    invariant(item.sourceLexemeId && item.sourceSenseId, "curation item missing source IDs");
    invariant(item.koGloss?.trim(), item.sourceSenseId + ": Korean gloss missing");
    invariant(item.example?.trim(), item.sourceSenseId + ": German example missing");
    invariant(/^[ABC][12]\+?$/.test(item.cefr?.level || ""), item.sourceSenseId + ": invalid CEFR");
    invariant(item.cefr.confidence >= 0 && item.cefr.confidence <= 1, item.sourceSenseId + ": invalid confidence");
  }

  unique(records.map((record) => record.revisionId), "record revision ID");
  invariant(records.length === new Set(curation.items.map((item) => item.sourceLexemeId)).size, "lexeme grouping mismatch");
  const allSenseIds = [], allGlossIds = [], allExampleIds = [], allCefrIds = [];
  for (const record of records) {
    invariant(record.schemaVersion === "2.0.0" && record.recordType === "lexeme", "invalid v2 record envelope");
    invariant(record.releaseId === curation.releaseId, record.revisionId + ": release mismatch");
    invariant(record.language === "de", record.revisionId + ": language must be de");
    invariant(record.lexemeId && record.revisionId, "stable and revision IDs are required");
    invariant(record.lemma?.text && record.lemma?.normalized && record.lemma?.normalizationVersion, "lemma metadata missing");
    invariant(record.partOfSpeech?.value, record.revisionId + ": POS missing");
    invariant(record.quality?.status === "research-only", record.revisionId + ": only research-only is allowed");
    invariant(record.attributes?.projectReview?.externalHumanReview === false, record.revisionId + ": human review claim");
    invariant(record.attributes?.cefrNotice?.includes("not source-provided"), record.revisionId + ": source CEFR disclaimer missing");
    const senseIds = new Set(record.senses.map((item) => item.id));
    const glossIds = new Set(record.glosses.map((item) => item.id));
    const exampleIds = new Set(record.examples.map((item) => item.id));
    const provenanceIds = new Set(record.provenance.map((item) => item.id));
    unique([...senseIds], record.revisionId + " sense ID");
    unique([...glossIds], record.revisionId + " gloss ID");
    unique([...exampleIds], record.revisionId + " example ID");
    unique([...provenanceIds], record.revisionId + " provenance ID");

    for (const sense of record.senses) {
      allSenseIds.push(sense.id);
      invariant(sense.sourceSenseIds.length === 1, sense.id + ": exactly one source sense is required");
      invariant(sense.provenanceRefs.every((id) => provenanceIds.has(id)), sense.id + ": bad provenance ref");
      invariant(sense.glossIds.length === 2 && sense.glossIds.every((id) => glossIds.has(id)), sense.id + ": bad gloss refs");
      invariant(sense.exampleIds.length === 1 && exampleIds.has(sense.exampleIds[0]), sense.id + ": bad example ref");
      const senseGlosses = record.glosses.filter((gloss) => gloss.senseId === sense.id);
      const english = senseGlosses.find((gloss) => gloss.language === "en");
      const korean = senseGlosses.find((gloss) => gloss.language === "ko");
      invariant(english?.method === "source" && english.reviewStatus === "source", sense.id + ": English source gloss invalid");
      invariant(korean?.method === "machine-translation", sense.id + ": Korean method must disclose machine translation");
      invariant(korean?.reviewStatus === "unreviewed", sense.id + ": Korean gloss cannot be reviewed");
      invariant(korean?.translation?.sourceGlossId === english.id, sense.id + ": translation lineage missing");
      invariant(korean?.translation?.generator?.provider === "OpenAI", sense.id + ": generator identity missing");
      invariant(korean?.attributes?.projectReview?.externalHumanReview === false, sense.id + ": false review claim");
      allGlossIds.push(...senseGlosses.map((gloss) => gloss.id));

      const example = record.examples.find((candidate) => candidate.senseIds.includes(sense.id));
      invariant(example?.language === "de" && example.contentKind === "generated", sense.id + ": project example invalid");
      invariant(example.reviewStatus === "unreviewed", sense.id + ": example cannot be reviewed");
      invariant(example.pii?.classification === "none" && example.pii?.reviewStatus === "automated", sense.id + ": PII gate invalid");
      invariant(example.attributes?.projectReview?.externalHumanReview === false, sense.id + ": example review claim");
      allExampleIds.push(example.id);

      const cefr = record.cefrAnnotations.find((annotation) => annotation.target?.id === sense.id);
      invariant(cefr, sense.id + ": CEFR annotation missing");
      invariant(cefr.target.type === "sense", sense.id + ": CEFR target must be sense");
      invariant(cefr.sourceScope === "sense" && cefr.assertedScope === "sense", sense.id + ": CEFR scope mismatch");
      invariant(cefr.method === "derived", sense.id + ": CEFR must be derived");
      invariant(cefr.confidence >= 0 && cefr.confidence <= 1, sense.id + ": CEFR confidence invalid");
      invariant(cefr.evidence?.some((item) => item.type === "guideline"), sense.id + ": CEFR evidence missing");
      invariant(cefr.displayLabel.startsWith("프로젝트 추정 "), sense.id + ": CEFR display disclosure missing");
      invariant(!JSON.stringify(cefr).toLowerCase().includes("merlin"), sense.id + ": MERLIN promotion prohibited");
      allCefrIds.push(cefr.id);
    }
    invariant(!record.glosses.some((gloss) => gloss.reviewStatus === "reviewed"), record.revisionId + ": reviewed gloss prohibited");
    invariant(!record.examples.some((example) => example.reviewStatus === "reviewed"), record.revisionId + ": reviewed example prohibited");
  }
  unique(allSenseIds, "stable sense ID"); unique(allGlossIds, "gloss ID");
  unique(allExampleIds, "example ID"); unique(allCefrIds, "CEFR ID");
  invariant(allSenseIds.length === curation.items.length, "curation/record sense count mismatch");

  invariant(release.schemaVersion === "2.0.0" && release.recordSchemaVersion === "2.0.0", "release schema mismatch");
  invariant(release.releaseId === curation.releaseId && release.immutable === true, "immutable release identity mismatch");
  invariant(release.status === "internal", "unreviewed seed release must be internal");
  const artifact = release.artifacts.find((item) => item.path === "records.jsonl");
  invariant(artifact, "records artifact missing");
  invariant(artifact.bytes === recordBytes.byteLength, "records byte count mismatch");
  invariant(artifact.sha256 === digest(recordBytes), "records checksum mismatch");
  invariant(artifact.recordCount === records.length, "records count mismatch");
  invariant(release.licenseBundle.manifestSha256 === digest(licenseBytes), "license manifest checksum mismatch");
  invariant(release.licenseBundle.attributionSha256 === digest(attributionBytes), "attribution checksum mismatch");
  invariant(release.gateResults.some((gate) => gate.stage === "userDisplay" && gate.outcome === "fail" && gate.blocking), "user display must have a blocking failure");
  invariant(!release.gateResults.some((gate) => gate.stage === "userDisplay" && gate.outcome === "pass"), "user display cannot pass");

  invariant(license.outputLicense === "CC-BY-SA-4.0", "output license must be CC-BY-SA-4.0");
  for (const right of ["commercialUse", "modification", "storage", "publicDisplay", "redistribution"]) {
    invariant(license.grants?.[right] === true, "license right missing: " + right);
  }
  invariant(license.reviewDisclosure?.externalHumanReview === false, "license review disclosure mismatch");
  invariant(kaikkiSource.source.rights.licenseExpression === "CC-BY-SA-4.0", "Kaikki license mismatch");
  invariant(approved(kaikkiSource.source.decisions), "approved Kaikki source decisions missing");
  invariant(projectSource.source.decisions.userDisplay.state === "denied", "project user display must be denied");
  invariant(projectSource.source.decisions.redistribute.state === "denied", "staged redistribution must be denied");
  invariant(projectSource.source.lifecycle.reason.includes("external human review is explicitly false"), "review disclosure missing");
  invariant(attribution.includes("remain unreviewed until external human review"), "attribution review disclosure missing");
  invariant(attribution.includes("not approved for user display or automatic vocabulary registration"), "automatic registration block missing");

  return {
    releaseId: release.releaseId, releaseStatus: release.status, lexemes: records.length, senses: allSenseIds.length,
    glosses: allGlossIds.length, examples: allExampleIds.length, cefrAnnotations: allCefrIds.length,
    reviewStatus: "unreviewed", externalHumanReview: false, artifactSha256: artifact.sha256, license: license.outputLicense
  };
}

async function cli() {
  const rootFlag = process.argv.indexOf("--seed-root");
  const seedRoot = rootFlag >= 0 ? path.resolve(process.argv[rootFlag + 1]) : defaultSeedRoot;
  const result = await auditSeed(seedRoot);
  console.log("German-Korean corpus seed audit passed.");
  console.log(JSON.stringify(result, null, 2));
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  cli().catch((error) => { console.error("German-Korean corpus seed audit failed:"); console.error(error.message || error); process.exitCode = 1; });
}
