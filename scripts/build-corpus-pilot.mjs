#!/usr/bin/env node

import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { once } from "node:events";
import path from "node:path";
import readline from "node:readline";
import { createGunzip } from "node:zlib";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const corpusRoot = path.join(repoRoot, "data", "corpus");
const rawRoot = path.join(corpusRoot, "raw");
const outputRoot = path.join(corpusRoot, "derived", "pilot-v1");
const schemaVersion = "1.0.0";

const requiredSourceIds = [
  "kaikki-simple-en",
  "kaikki-de-seed",
  "octanove-en-c1c2",
  "merlin-v1.2",
  "kelly-sv"
];

function hashId(value) {
  return createHash("sha256").update(value).digest("hex").slice(0, 20);
}

function uniqueStrings(values) {
  return [...new Set(values.filter((value) => typeof value === "string" && value.trim()).map((value) => value.trim()))];
}

function normalizePos(value) {
  const normalized = String(value || "unknown").trim().toLowerCase();
  const aliases = {
    adj: "adjective",
    adv: "adverb",
    det: "determiner",
    intj: "interjection",
    name: "proper-noun",
    num: "numeral",
    prep: "preposition",
    pron: "pronoun",
    "proper noun": "proper-noun"
  };
  return aliases[normalized] || normalized.replace(/\s+/g, "-");
}

function parseCsv(content) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < content.length; index += 1) {
    const character = content[index];
    if (quoted) {
      if (character === '"' && content[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  if (field || row.length) {
    row.push(field.replace(/\r$/, ""));
    rows.push(row);
  }

  const headers = rows.shift() || [];
  return rows
    .filter((values) => values.some((value) => value !== ""))
    .map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] || ""])));
}

function decodeXml(value) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function xmlValues(block, tag) {
  const values = [];
  const expression = new RegExp("<" + tag + ">([\\s\\S]*?)</" + tag + ">", "g");
  for (const match of block.matchAll(expression)) {
    values.push(decodeXml(match[1].trim()));
  }
  return values;
}

function normalizeExamples(examples, language) {
  if (!Array.isArray(examples)) {
    return [];
  }
  return examples
    .map((example) => {
      const text = typeof example === "string" ? example : example?.text;
      if (typeof text !== "string" || !text.trim()) {
        return null;
      }
      return {
        text: text.trim(),
        language,
        labels: uniqueStrings([...(example?.tags || []), ...(example?.raw_tags || [])])
      };
    })
    .filter(Boolean);
}

function normalizeWiktionaryEntry(entry, options) {
  const lemma = String(entry.word || "").trim();
  const pos = normalizePos(entry.pos);
  const recordKey = lemma + ":" + pos + ":" + options.recordOrdinal;
  const forms = (entry.forms || [])
    .filter((form) => typeof form?.form === "string" && form.form.trim())
    .map((form) => ({
      form: form.form.trim(),
      tags: uniqueStrings([...(form.tags || []), ...(form.raw_tags || [])])
    }));

  const senses = (entry.senses || []).map((sense, senseIndex) => {
    const glossTexts = uniqueStrings([...(sense.glosses || []), ...(sense.raw_glosses || [])]);
    const sourceSenseId = typeof sense.id === "string" ? sense.id : undefined;
    const senseId = sourceSenseId || options.sourceId + ":sense:" + hashId(recordKey + ":" + senseIndex + ":" + glossTexts.join("|"));
    const normalized = {
      id: senseId,
      glosses: glossTexts.map((text) => ({ text, language: "en" })),
      usageLabels: uniqueStrings([
        ...(sense.tags || []),
        ...(sense.raw_tags || []),
        ...(sense.topics || [])
      ]),
      examples: normalizeExamples(sense.examples, options.language)
    };
    if (sourceSenseId) {
      normalized.sourceSenseId = sourceSenseId;
    }
    return normalized;
  });

  return {
    schemaVersion,
    recordType: "lexeme",
    id: options.language + ":lexeme:" + hashId(options.sourceId + ":" + recordKey),
    language: options.language,
    lemma,
    pos,
    forms,
    senses,
    usageExamples: normalizeExamples(entry.examples, options.language),
    cefr: options.cefr || [],
    provenance: [{ sourceId: options.sourceId, sourceRecordKey: recordKey }],
    attributes: {
      sourceLanguageName: entry.lang || undefined,
      etymologyText: entry.etymology_text || undefined
    }
  };
}

async function writeJsonLine(stream, value) {
  if (!stream.write(JSON.stringify(value) + "\n")) {
    await once(stream, "drain");
  }
}

async function closeStream(stream) {
  stream.end();
  await once(stream, "finish");
}

function increment(counter, key, amount = 1) {
  counter[key] = (counter[key] || 0) + amount;
}

function countLexeme(record, counts) {
  increment(counts.lexemesByLanguage, record.language);
  increment(counts.sensesByLanguage, record.language, record.senses.length);
  const examples = record.usageExamples.length + record.senses.reduce((total, sense) => total + sense.examples.length, 0);
  increment(counts.examplesByLanguage, record.language, examples);
  for (const annotation of record.cefr) {
    increment(counts.cefrByScope, annotation.scope);
  }
}

async function buildEnglish(lexemeStream, counts) {
  const profilePath = path.join(rawRoot, "octanove-en-c1c2", "octanove-vocabulary-profile-c1c2-1.0.csv");
  const profileRows = parseCsv(await readFile(profilePath, "utf8"));
  const byHeadword = new Map();
  for (const row of profileRows) {
    const key = row.headword.trim().toLocaleLowerCase("en");
    const values = byHeadword.get(key) || [];
    values.push(row);
    byHeadword.set(key, values);
  }

  const sourcePath = path.join(rawRoot, "kaikki-simple-en", "simple-extract.jsonl.gz");
  const input = createReadStream(sourcePath).pipe(createGunzip());
  const lines = readline.createInterface({ input, crlfDelay: Infinity });
  let ordinal = 0;

  for await (const line of lines) {
    ordinal += 1;
    if (!line.trim()) {
      continue;
    }
    const entry = JSON.parse(line);
    if (entry.lang_code !== "en" || typeof entry.word !== "string") {
      continue;
    }
    const candidates = byHeadword.get(entry.word.toLocaleLowerCase("en")) || [];
    const matching = candidates.filter((candidate) => normalizePos(candidate.pos) === normalizePos(entry.pos));
    if (!matching.length) {
      continue;
    }

    const annotations = [...new Map(matching.map((candidate) => [
      candidate.CEFR,
      {
        level: candidate.CEFR,
        scope: "lexeme",
        method: "source",
        sourceId: "octanove-en-c1c2",
        confidence: 1,
        evidence: "headword=" + candidate.headword + "; pos=" + candidate.pos
      }
    ])).values()];

    const record = normalizeWiktionaryEntry(entry, {
      sourceId: "kaikki-simple-en",
      language: "en",
      recordOrdinal: ordinal,
      cefr: annotations
    });
    record.provenance.push({
      sourceId: "octanove-en-c1c2",
      sourceRecordKey: entry.word + ":" + normalizePos(entry.pos)
    });
    await writeJsonLine(lexemeStream, record);
    countLexeme(record, counts);
  }
}

async function buildGermanLexemes(lexemeStream, counts) {
  const directory = path.join(rawRoot, "kaikki-de-seed");
  const files = (await readdir(directory)).filter((name) => name.endsWith(".jsonl")).sort();
  let ordinal = 0;
  for (const file of files) {
    const content = await readFile(path.join(directory, file), "utf8");
    for (const line of content.split(/\r?\n/)) {
      if (!line.trim()) {
        continue;
      }
      ordinal += 1;
      const entry = JSON.parse(line);
      if (entry.lang_code !== "de") {
        continue;
      }
      const record = normalizeWiktionaryEntry(entry, {
        sourceId: "kaikki-de-seed",
        language: "de",
        recordOrdinal: ordinal,
        cefr: []
      });
      await writeJsonLine(lexemeStream, record);
      countLexeme(record, counts);
    }
  }
}

async function buildSwedish(lexemeStream, counts) {
  const sourcePath = path.join(rawRoot, "kelly-sv", "kelly.xml");
  const xml = await readFile(sourcePath, "utf8");
  const levelMap = { "1": "A1", "2": "A2", "3": "B1", "4": "B2", "5": "C1", "6": "C2" };

  for (const match of xml.matchAll(/<LexicalEntry>([\s\S]*?)<\/LexicalEntry>/g)) {
    const block = match[1];
    const sourceId = xmlValues(block, "id")[0];
    const lemma = xmlValues(block, "gf")[0];
    const level = levelMap[xmlValues(block, "cefr")[0]];
    if (!sourceId || !lemma || !level) {
      continue;
    }
    const examples = xmlValues(block, "example")
      .filter(Boolean)
      .map((text) => ({ text, language: "sv", labels: [] }));
    const record = {
      schemaVersion,
      recordType: "lexeme",
      id: "sv:lexeme:" + hashId("kelly-sv:" + sourceId),
      language: "sv",
      lemma,
      pos: normalizePos(xmlValues(block, "pos")[0]),
      forms: [],
      senses: [],
      usageExamples: examples,
      cefr: [{
        level,
        scope: "lexeme",
        method: "source",
        sourceId: "kelly-sv",
        confidence: 1,
        evidence: "Kelly entry " + sourceId
      }],
      provenance: [{ sourceId: "kelly-sv", sourceRecordKey: sourceId }],
      attributes: {
        rawFrequency: xmlValues(block, "raw")[0] || undefined,
        wordsPerMillion: xmlValues(block, "wpm")[0] || undefined,
        sourceClass: xmlValues(block, "source")[0] || undefined,
        grammarMarker: xmlValues(block, "grammar")[0] || undefined,
        saldoIds: xmlValues(block, "saldo")
      }
    };
    await writeJsonLine(lexemeStream, record);
    countLexeme(record, counts);
  }
}

function metadataValue(content, label) {
  const escaped = label.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&");
  return content.match(new RegExp("^" + escaped + "\\s*:\\s*(.+)$", "mi"))?.[1]?.trim();
}

async function buildGermanTexts(textStream, counts) {
  const directory = path.join(rawRoot, "merlin-v1.2", "merlin-text-v1.2", "meta_ltext", "german");
  const files = (await readdir(directory)).filter((name) => name.endsWith(".txt")).sort();
  for (const file of files) {
    const content = await readFile(path.join(directory, file), "utf8");
    const marker = content.match(/Learner text:\s*/i);
    const text = marker ? content.slice(marker.index + marker[0].length).trim() : "";
    const overallRating = metadataValue(content, "Overall CEFR rating");
    if (!text || !overallRating || !/^[ABC][12]\+?$/.test(overallRating)) {
      continue;
    }
    const sourceTextId = path.basename(file, ".txt");
    const taskValue = metadataValue(content, "Task") || "";
    const taskMatch = taskValue.match(/^(.*?)(?:\s+-\s+ID:\s*(.+))?$/);
    const record = {
      schemaVersion,
      recordType: "text",
      id: "de:text:" + hashId("merlin-v1.2:" + sourceTextId),
      language: "de",
      text,
      cefr: [{
        level: overallRating,
        scope: "text",
        method: "source",
        sourceId: "merlin-v1.2",
        confidence: 1,
        evidence: "Overall CEFR rating"
      }],
      provenance: [{ sourceId: "merlin-v1.2", sourceRecordKey: sourceTextId }],
      attributes: {
        sourceTextId,
        testLevel: metadataValue(content, "CEFR level of test") || undefined,
        task: taskMatch?.[1]?.trim() || undefined,
        taskId: taskMatch?.[2]?.trim() || undefined
      }
    };
    await writeJsonLine(textStream, record);
    increment(counts.textsByLanguage, "de");
    increment(counts.cefrByScope, "text");
  }
}

async function main() {
  const manifest = JSON.parse(await readFile(path.join(corpusRoot, "sources.json"), "utf8"));
  const approved = new Set(manifest.sources.filter((source) => source.status === "approved").map((source) => source.id));
  const missingApproval = requiredSourceIds.filter((sourceId) => !approved.has(sourceId));
  if (missingApproval.length) {
    throw new Error("Required source is not approved: " + missingApproval.join(", "));
  }

  await mkdir(outputRoot, { recursive: true });
  const lexemePath = path.join(outputRoot, "lexemes.jsonl");
  const textPath = path.join(outputRoot, "texts.jsonl");
  const lexemeStream = createWriteStream(lexemePath, { encoding: "utf8" });
  const textStream = createWriteStream(textPath, { encoding: "utf8" });
  const counts = {
    lexemesByLanguage: {},
    sensesByLanguage: {},
    examplesByLanguage: {},
    textsByLanguage: {},
    cefrByScope: {}
  };

  await Promise.all([
    (async () => {
      await buildEnglish(lexemeStream, counts);
      await buildGermanLexemes(lexemeStream, counts);
      await buildSwedish(lexemeStream, counts);
    })(),
    buildGermanTexts(textStream, counts)
  ]);

  await Promise.all([closeStream(lexemeStream), closeStream(textStream)]);
  const report = {
    schemaVersion,
    generatedAt: new Date().toISOString(),
    sourceIds: requiredSourceIds,
    counts,
    invariants: {
      germanRequired: true,
      sourceProvidedSenseCefrCount: 0,
      textCefrNotPromotedToLexemes: true,
      approvedSourcesOnly: true
    },
    warnings: [
      "English source CEFR covers C1/C2 only in this approved pilot.",
      "German source CEFR is text-scoped; German lexical senses intentionally have no source CEFR label.",
      "Swedish Kelly labels are lexeme-scoped and do not distinguish senses."
    ]
  };
  await writeFile(path.join(outputRoot, "report.json"), JSON.stringify(report, null, 2) + "\n", "utf8");

  console.log("Corpus pilot built.");
  console.log(JSON.stringify(counts, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
