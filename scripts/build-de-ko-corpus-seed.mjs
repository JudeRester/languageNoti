#!/usr/bin/env node

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const corpusRoot = path.join(repoRoot, "data", "corpus");
const seedRoot = path.join(corpusRoot, "seeds", "de-ko-canary-v1");
const derivedFile = path.join(corpusRoot, "derived", "pilot-v1", "lexemes.jsonl");
const rawRoot = path.join(corpusRoot, "raw", "kaikki-de-seed");
const policyVersion = "corpus-collection-policy-2026-07-20";
const sourceSnapshotId = "kaikki-de-seed-enwiktionary-2026-07-06-extract-2026-07-16";
const projectSnapshotId = "langti-de-ko-curation-2026-07-20.1";
const builtAt = "2026-07-20T09:30:00.000Z";

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function suffix(id) {
  return id.split(":").at(-1);
}

async function fileDescriptor(file, relativeTo = repoRoot) {
  const content = await readFile(file);
  return {
    path: path.relative(relativeTo, file).split(path.sep).join("/"),
    bytes: content.byteLength,
    mediaType: file.endsWith(".jsonl") ? "application/x-ndjson" : "application/json",
    sha256: sha256(content)
  };
}

async function readJson(file) {
  return JSON.parse(await readFile(file, "utf8"));
}

async function readJsonLines(file) {
  return (await readFile(file, "utf8"))
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function projectReview(review) {
  return {
    status: review.status,
    reviewerType: review.reviewerType,
    externalHumanReview: false,
    reviewPasses: review.reviewPasses,
    reviewedAt: review.reviewedAt
  };
}

function buildRecord(source, selected, curation) {
  const lexemeSuffix = suffix(source.id);
  const lexemeId = `langti:de:lexeme:${lexemeSuffix}`;
  const revisionId = `${curation.releaseId}:lexeme:${lexemeSuffix}`;
  const lexemeProvenanceId = `prov:kaikki:lexeme:${lexemeSuffix}`;
  const sourceRecordKey = source.provenance?.find((item) => item.sourceId === "kaikki-de-seed")?.sourceRecordKey || source.id;
  const provenance = [
    {
      id: lexemeProvenanceId,
      sourceId: "kaikki-de-seed",
      sourceSnapshotId,
      sourceRecordKey,
      sourceUrl: "https://kaikki.org/dictionary/German/index.html",
      retrievedAt: "2026-07-20T06:01:48.000Z",
      licenseExpression: "CC-BY-SA-4.0",
      transformation: {
        type: "extract",
        tool: "build-de-ko-corpus-seed.mjs",
        version: "1.0.0",
        changeDescription: "Selected a source lexeme and retained its forms for the German-Korean canary."
      },
      parentProvenanceRefs: []
    }
  ];
  const senses = [];
  const glosses = [];
  const examples = [];
  const cefrAnnotations = [];

  for (let order = 0; order < selected.length; order += 1) {
    const item = selected[order];
    const sourceSense = source.senses.find((sense) => sense.id === item.sourceSenseId);
    if (!sourceSense) {
      throw new Error(`Missing source sense ${item.sourceSenseId} in ${source.id}`);
    }
    const sourceGloss = sourceSense.glosses?.[item.sourceGlossIndex];
    if (!sourceGloss?.text) {
      throw new Error(`Missing source gloss ${item.sourceSenseId}[${item.sourceGlossIndex}]`);
    }

    const senseSuffix = suffix(item.sourceSenseId);
    const senseId = `langti:de:sense:${senseSuffix}`;
    const sourceGlossId = `${senseId}:gloss:en`;
    const koreanGlossId = `${senseId}:gloss:ko`;
    const exampleId = `${senseId}:example:de:project-1`;
    const sourceSenseProvId = `prov:kaikki:sense:${senseSuffix}`;
    const koreanGlossProvId = `prov:langti:gloss:ko:${senseSuffix}`;
    const exampleProvId = `prov:langti:example:de:${senseSuffix}`;
    const cefrProvId = `prov:langti:cefr:${senseSuffix}`;

    provenance.push(
      {
        id: sourceSenseProvId,
        sourceId: "kaikki-de-seed",
        sourceSnapshotId,
        sourceRecordKey: item.sourceSenseId,
        sourceField: `senses.${item.sourceSenseId}`,
        sourceUrl: "https://kaikki.org/dictionary/German/index.html",
        retrievedAt: "2026-07-20T06:01:48.000Z",
        licenseExpression: "CC-BY-SA-4.0",
        transformation: { type: "source" },
        parentProvenanceRefs: [lexemeProvenanceId]
      },
      {
        id: koreanGlossProvId,
        sourceId: "langti-project-curation",
        sourceSnapshotId: projectSnapshotId,
        sourceRecordKey: item.sourceSenseId,
        sourceField: "koGloss",
        licenseExpression: "CC-BY-SA-4.0",
        transformation: {
          type: "translate",
          tool: "OpenAI Codex",
          version: "GPT-5",
          changeDescription: "Project-agent Korean translation and curation pass; unreviewed until external human review."
        },
        parentProvenanceRefs: [sourceSenseProvId]
      },
      {
        id: exampleProvId,
        sourceId: "langti-project-curation",
        sourceSnapshotId: projectSnapshotId,
        sourceRecordKey: item.sourceSenseId,
        sourceField: "example",
        licenseExpression: "CC-BY-SA-4.0",
        transformation: {
          type: "derive",
          tool: "OpenAI Codex",
          version: "GPT-5",
          changeDescription: "Project-agent-authored German pilot example; no external human review."
        },
        parentProvenanceRefs: [sourceSenseProvId]
      },
      {
        id: cefrProvId,
        sourceId: "langti-project-curation",
        sourceSnapshotId: projectSnapshotId,
        sourceRecordKey: item.sourceSenseId,
        sourceField: "cefr",
        licenseExpression: "CC-BY-SA-4.0",
        transformation: {
          type: "derive",
          tool: "langti-de-ko-pilot-cefr-guideline",
          version: curation.cefrPolicy.evidenceVersion,
          changeDescription: "Sense-scoped project estimate; not a source-provided CEFR label."
        },
        parentProvenanceRefs: [sourceSenseProvId]
      }
    );

    senses.push({
      id: senseId,
      order: order + 1,
      sourceSenseIds: [item.sourceSenseId],
      glossIds: [sourceGlossId, koreanGlossId],
      exampleIds: [exampleId],
      usageLabels: [...new Set(sourceSense.usageLabels || [])],
      provenanceRefs: [sourceSenseProvId],
      attributes: {
        sourceGlossIndex: item.sourceGlossIndex,
        projectReview: projectReview(curation.review)
      }
    });
    glosses.push(
      {
        id: sourceGlossId,
        senseId,
        language: "en",
        text: sourceGloss.text,
        method: "source",
        reviewStatus: "source",
        provenanceRefs: [sourceSenseProvId],
        attributes: { sourceGlossIndex: item.sourceGlossIndex }
      },
      {
        id: koreanGlossId,
        senseId,
        language: "ko",
        text: item.koGloss,
        method: "machine-translation",
        reviewStatus: "unreviewed",
        provenanceRefs: [koreanGlossProvId],
        translation: {
          sourceGlossId,
          mode: "machine",
          translatedAt: curation.review.reviewedAt,
          reviewPolicyVersion: "langti-project-agent-review-v1",
          translatorRef: "langti-project-agent",
          generator: {
            provider: "OpenAI",
            model: "Codex",
            modelVersion: "GPT-5",
            policyVersion: "langti-project-agent-review-v1",
            confidence: item.cefr.confidence
          }
        },
        attributes: { projectReview: projectReview(curation.review) }
      }
    );
    examples.push({
      id: exampleId,
      language: "de",
      text: item.example,
      senseIds: [senseId],
      labels: ["project-authored", "pilot"],
      contentKind: "generated",
      reviewStatus: "unreviewed",
      correctionStatus: "not-needed",
      provenanceRefs: [exampleProvId],
      pii: { classification: "none", reviewStatus: "automated", evidenceRefs: [exampleProvId] },
      attributes: { projectReview: projectReview(curation.review) }
    });
    cefrAnnotations.push({
      id: `${senseId}:cefr:project-v1`,
      target: { type: "sense", id: senseId },
      sourceScope: curation.cefrPolicy.sourceScope,
      assertedScope: curation.cefrPolicy.assertedScope,
      level: item.cefr.level,
      method: curation.cefrPolicy.method,
      confidence: item.cefr.confidence,
      evidence: [{
        type: "guideline",
        reference: curation.cefrPolicy.evidenceReference,
        version: curation.cefrPolicy.evidenceVersion
      }],
      provenanceRefs: [cefrProvId],
      displayLabel: `${curation.cefrPolicy.displayPrefix} ${item.cefr.level}`
    });
  }

  const forms = (source.forms || []).map((form, index) => ({
    id: `${lexemeId}:form:${index + 1}`,
    text: form.form,
    tags: [...new Set(form.tags || [])],
    provenanceRefs: [lexemeProvenanceId],
    attributes: {}
  }));

  return {
    schemaVersion: "2.0.0",
    recordType: "lexeme",
    releaseId: curation.releaseId,
    lexemeId,
    revisionId,
    language: "de",
    lemma: {
      text: source.lemma,
      normalized: source.lemma.normalize("NFC").toLocaleLowerCase("de-DE"),
      normalizationVersion: "unicode-nfc-de-lower-v1"
    },
    partOfSpeech: { value: source.pos, sourceValue: source.pos },
    forms,
    senses,
    glosses,
    examples,
    cefrAnnotations,
    provenance,
    quality: {
      policyVersion,
      status: "research-only",
      reasonCodes: [
        "sense-linked",
        "korean-gloss-project-agent-unreviewed",
        "sense-linked-german-example",
        "pii-automated-none",
        "cc-by-sa-license-pass",
        "external-human-review-required-before-user-display"
      ]
    },
    legacyIds: { pilotV1LexemeId: source.id },
    attributes: {
      sourceLanguageName: source.attributes?.sourceLanguageName || "German",
      projectReview: projectReview(curation.review),
      cefrNotice: "Project-derived sense estimate; not source-provided and not derived from MERLIN text CEFR."
    }
  };
}

function grant(evidenceRefs) {
  return { state: "granted", evidenceRefs };
}

function decisions(prefix) {
  return Object.fromEntries(["collect", "internalUse", "userDisplay", "redistribute"].map((stage) => [
    stage,
    { state: "approved", gateResults: [`${prefix}:${stage}:pass`] }
  ]));
}

function internalOnlyDecisions(prefix) {
  return {
    collect: { state: "approved", gateResults: [`${prefix}:collect:pass`] },
    internalUse: { state: "approved", gateResults: [`${prefix}:internalUse:pass`] },
    userDisplay: {
      state: "denied",
      gateResults: [`${prefix}:userDisplay:blocked`],
      conditions: ["External human review is required before user display."]
    },
    redistribute: {
      state: "denied",
      gateResults: [`${prefix}:redistribute:blocked`],
      conditions: ["This staged seed is restricted to internal shadow evaluation."]
    }
  };
}

async function main() {
  const curationPath = path.join(seedRoot, "curation.json");
  const curation = await readJson(curationPath);
  const sourceRecords = await readJsonLines(derivedFile);
  const sourceMap = new Map(sourceRecords.filter((record) => record.language === "de").map((record) => [record.id, record]));
  const selectedByLexeme = new Map();
  for (const item of curation.items) {
    const values = selectedByLexeme.get(item.sourceLexemeId) || [];
    values.push(item);
    selectedByLexeme.set(item.sourceLexemeId, values);
  }
  const records = [...selectedByLexeme].map(([sourceLexemeId, selected]) => {
    const source = sourceMap.get(sourceLexemeId);
    if (!source) throw new Error(`Missing source lexeme ${sourceLexemeId}`);
    return buildRecord(source, selected, curation);
  });
  const recordsContent = records.map((record) => JSON.stringify(record)).join("\n") + "\n";
  const recordsPath = path.join(seedRoot, "records.jsonl");
  await writeFile(recordsPath, recordsContent);

  const rawFiles = [...new Set(records.map((record) => record.lemma.text))]
    .sort((a, b) => a.localeCompare(b, "de"))
    .map((lemma) => path.join(rawRoot, `${lemma}.jsonl`));
  for (const rawFile of rawFiles) await stat(rawFile);
  const rawDescriptors = await Promise.all(rawFiles.map((file) => fileDescriptor(file)));
  const curationDescriptor = await fileDescriptor(curationPath);
  const rightsEvidence = ["cc-by-sa", "wikimedia-terms"];
  const allUses = ["collect", "internalUse", "userDisplay", "redistribute"];

  const kaikkiManifest = {
    schemaVersion: "2.0.0",
    policyVersion,
    source: {
      id: "kaikki-de-seed",
      name: "Kaikki German dictionary extract from English Wiktionary",
      sourcePage: "https://kaikki.org/dictionary/German/index.html",
      downloads: ["https://kaikki.org/dictionary/rawdata.html"],
      languages: ["de", "en"],
      lifecycle: {
        state: "active",
        reviewedAt: builtAt,
        reviewDueAt: "2027-07-20T00:00:00.000Z",
        reviewer: "langti-corpus-policy-review",
        reason: "CC BY-SA 4.0 permits commercial use, modification, storage, display, and redistribution with attribution/share-alike obligations."
      },
      snapshots: [{
        id: sourceSnapshotId,
        upstreamVersion: "enwiktionary-2026-07-06;kaikki-extract-2026-07-16",
        retrievedAt: "2026-07-20T06:01:48.000Z",
        immutable: true,
        files: rawDescriptors
      }],
      rights: {
        licenseExpression: "CC-BY-SA-4.0",
        evidence: [
          { id: "cc-by-sa", url: "https://creativecommons.org/licenses/by-sa/4.0/legalcode.en", retrievedAt: builtAt },
          { id: "wikimedia-terms", url: "https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use", retrievedAt: builtAt }
        ],
        grants: {
          commercialUse: grant(rightsEvidence), copyAndStore: grant(rightsEvidence), modify: grant(rightsEvidence),
          publicDisplay: grant(rightsEvidence), redistribute: grant(rightsEvidence)
        },
        obligations: [
          { type: "attribution", appliesTo: allUses, fulfillmentRule: "retain-kaikki-wiktionary-attribution" },
          { type: "shareAlike", appliesTo: ["userDisplay", "redistribute"], fulfillmentRule: "release-adaptations-under-CC-BY-SA-4.0", compatibleOutputLicenses: ["CC-BY-SA-4.0"] },
          { type: "indicateChanges", appliesTo: ["userDisplay", "redistribute"], fulfillmentRule: "identify-korean-translation-cefr-estimate-and-generated-example" },
          { type: "preserveNotices", appliesTo: ["redistribute"], fulfillmentRule: "ship-attribution-bundle" }
        ]
      },
      contentPolicy: {
        cefrSourceScopes: [],
        glossLanguages: ["en"],
        contentKinds: ["lexeme", "sense", "gloss", "form"],
        pii: { classification: "none", reviewState: "automated", publicReleaseAllowed: true, evidenceRefs: [] },
        notes: ["This source provides no German sense-level CEFR labels."]
      },
      decisions: decisions("kaikki-de-seed")
    }
  };

  const projectManifest = {
    schemaVersion: "2.0.0",
    policyVersion,
    source: {
      id: "langti-project-curation",
      name: "LangTi German-Korean canary project curation",
      sourcePage: "https://langti.local/corpus/de-ko-canary-v1",
      downloads: ["https://langti.local/corpus/de-ko-canary-v1/curation.json"],
      languages: ["de", "ko"],
      lifecycle: {
        state: "active",
        reviewedAt: curation.review.reviewedAt,
        reviewDueAt: "2026-08-20T00:00:00.000Z",
        reviewer: "langti-project-agent",
        reason: "Project-agent pilot curation; external human review is explicitly false and user display is blocked."
      },
      snapshots: [{
        id: projectSnapshotId,
        upstreamVersion: "1.0.0",
        retrievedAt: curation.review.reviewedAt,
        immutable: true,
        files: [curationDescriptor]
      }],
      rights: {
        licenseExpression: "CC-BY-SA-4.0",
        evidence: [
          { id: "cc-by-sa", url: "https://creativecommons.org/licenses/by-sa/4.0/legalcode.en", retrievedAt: builtAt },
          { id: "openai-output-terms", url: "https://openai.com/policies/service-terms/", retrievedAt: builtAt, note: "As-between-the-parties output terms were checked; project remains responsible for accuracy and rights." }
        ],
        grants: {
          commercialUse: grant(["cc-by-sa", "openai-output-terms"]), copyAndStore: grant(["cc-by-sa", "openai-output-terms"]),
          modify: grant(["cc-by-sa", "openai-output-terms"]), publicDisplay: grant(["cc-by-sa", "openai-output-terms"]),
          redistribute: grant(["cc-by-sa", "openai-output-terms"])
        },
        obligations: [
          { type: "attribution", appliesTo: allUses, fulfillmentRule: "identify-langti-project-agent-curation" },
          { type: "shareAlike", appliesTo: ["userDisplay", "redistribute"], fulfillmentRule: "release-project-contributions-under-CC-BY-SA-4.0", compatibleOutputLicenses: ["CC-BY-SA-4.0"] },
          { type: "indicateChanges", appliesTo: ["userDisplay", "redistribute"], fulfillmentRule: "preserve-machine-translation-and-derived-cefr-labels" }
        ]
      },
      contentPolicy: {
        cefrSourceScopes: ["sense"],
        glossLanguages: ["ko"],
        contentKinds: ["gloss", "example", "cefr"],
        pii: { classification: "none", reviewState: "automated", publicReleaseAllowed: true, evidenceRefs: [] },
        notes: [
          "Korean glosses and German examples are project-agent curated.",
          "External human review has not been completed.",
          "CEFR labels are derived project estimates at sense scope and do not use MERLIN text CEFR."
        ]
      },
      decisions: internalOnlyDecisions("langti-project-curation")
    }
  };

  const kaikkiPath = path.join(seedRoot, "source-kaikki.json");
  const projectPath = path.join(seedRoot, "source-project-curation.json");
  await writeFile(kaikkiPath, JSON.stringify(kaikkiManifest, null, 2) + "\n");
  await writeFile(projectPath, JSON.stringify(projectManifest, null, 2) + "\n");
  const sourceFiles = await Promise.all([kaikkiPath, projectPath].map(async (file) => ({
    ...(await fileDescriptor(file, seedRoot)), licenseExpression: "CC-BY-SA-4.0"
  })));
  const licenseManifest = {
    schemaVersion: "1.0.0",
    releaseId: curation.releaseId,
    outputLicense: "CC-BY-SA-4.0",
    sources: sourceFiles,
    grants: { commercialUse: true, modification: true, storage: true, publicDisplay: true, redistribution: true },
    obligations: ["attribution", "share-alike", "indicate-changes", "preserve-notices"],
    reviewDisclosure: projectReview(curation.review)
  };
  const licensePath = path.join(seedRoot, "license-manifest.json");
  await writeFile(licensePath, JSON.stringify(licenseManifest, null, 2) + "\n");
  const attribution = `# LangTi German-Korean canary seed attribution\n\n` +
    `Release: \`${curation.releaseId}\`\n\n` +
    `This seed contains German lexemes, senses, forms, and English glosses derived from the Kaikki German machine-readable dictionary, which is extracted from English Wiktionary. Source: https://kaikki.org/dictionary/German/index.html\n\n` +
    `The adapted seed is distributed under CC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0/\n\n` +
    `Changes: LangTi selected senses, translated English glosses into Korean, authored short German pilot examples, assigned stable project IDs, and added sense-scoped project CEFR estimates. These fields received project-agent curation only and remain unreviewed until external human review. This release is internal shadow data and is not approved for user display or automatic vocabulary registration. MERLIN text CEFR was not copied to any lexeme or sense.\n`;
  const attributionPath = path.join(seedRoot, "ATTRIBUTION.md");
  await writeFile(attributionPath, attribution);

  const recordsDescriptor = await fileDescriptor(recordsPath, seedRoot);
  const licenseDescriptor = await fileDescriptor(licensePath, seedRoot);
  const attributionDescriptor = await fileDescriptor(attributionPath, seedRoot);
  let gitCommit = process.env.CORPUS_BUILDER_COMMIT;
  if (!gitCommit) {
    gitCommit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim();
  }
  const gateResults = [
    { gateId: "de-ko-canary:collect:pass", stage: "collect", outcome: "pass", blocking: true, checkedAt: builtAt,
      checker: "langti-project-agent", evidenceRefs: ["license-manifest.json", "ATTRIBUTION.md", "curation.json"], violations: [] },
    { gateId: "de-ko-canary:internalUse:pass", stage: "internalUse", outcome: "pass", blocking: true, checkedAt: builtAt,
      checker: "langti-project-agent", evidenceRefs: ["license-manifest.json", "ATTRIBUTION.md", "curation.json"], violations: [] },
    { gateId: "de-ko-canary:userDisplay:blocked", stage: "userDisplay", outcome: "fail", blocking: true, checkedAt: builtAt,
      checker: "langti-project-agent", evidenceRefs: ["curation.json"], violations: ["External human review has not been completed."] },
    { gateId: "de-ko-canary:redistribute:blocked", stage: "redistribute", outcome: "notApplicable", blocking: false, checkedAt: builtAt,
      checker: "langti-project-agent", evidenceRefs: ["curation.json"], violations: ["Staged seed is restricted to internal shadow evaluation."] }
  ];
  const releaseManifest = {
    schemaVersion: "2.0.0",
    releaseId: curation.releaseId,
    recordSchemaVersion: "2.0.0",
    policyVersion,
    language: "de",
    status: "internal",
    immutable: true,
    builtAt,
    builder: { name: "build-de-ko-corpus-seed.mjs", version: "1.0.0", gitCommit },
    inputSnapshots: [sourceSnapshotId, projectSnapshotId],
    artifacts: [{ ...recordsDescriptor, recordCount: records.length, licenseFamily: "CC-BY-SA-4.0" }],
    licenseBundle: {
      manifestPath: licenseDescriptor.path,
      manifestSha256: licenseDescriptor.sha256,
      attributionPath: attributionDescriptor.path,
      attributionSha256: attributionDescriptor.sha256
    },
    gateResults,
    previousReleaseId: null
  };
  await writeFile(path.join(seedRoot, "release-manifest.json"), JSON.stringify(releaseManifest, null, 2) + "\n");
  console.log(JSON.stringify({
    releaseId: curation.releaseId,
    lexemes: records.length,
    senses: records.reduce((sum, record) => sum + record.senses.length, 0),
    glosses: records.reduce((sum, record) => sum + record.glosses.length, 0),
    examples: records.reduce((sum, record) => sum + record.examples.length, 0),
    cefrAnnotations: records.reduce((sum, record) => sum + record.cefrAnnotations.length, 0),
    artifactSha256: recordsDescriptor.sha256
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exitCode = 1;
});
