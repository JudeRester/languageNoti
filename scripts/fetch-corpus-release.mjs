#!/usr/bin/env node
/**
 * Fetch a corpus release from the private Forgejo repo into the git-ignored
 * data/corpus/downloads/<tag>/ directory, using CORPUS_TOKEN from the env.
 *
 * The releases repo (git.caja-pasatiempos.com/jude/corpus-de) is PRIVATE, so a
 * token with repository read access is required. The token is read from the
 * environment only and is never written to any tracked file or printed.
 *
 * Usage:
 *   CORPUS_TOKEN=... node scripts/fetch-corpus-release.mjs [--tag <tag>] [--repo jude/corpus-de]
 *   CORPUS_TOKEN=... node scripts/fetch-corpus-release.mjs --all   # every release (large!)
 *   # no --tag / no --all -> the latest (most recent) release
 *
 * Downloads records.jsonl + all manifest/curation/source sidecars.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.CORPUS_BASE_URL ?? "https://git.caja-pasatiempos.com";
const REPO = argValue("--repo") ?? "jude/corpus-de";
const TAG = argValue("--tag");
const ALL = process.argv.includes("--all");
const LIMIT = Number(argValue("--limit") ?? "0"); // optional cap on releases in --all mode
const TOKEN = process.env.CORPUS_TOKEN;

if (!TOKEN || TOKEN.trim().length === 0) {
  console.error("CORPUS_TOKEN is required (set it in the environment; never commit it).");
  process.exit(1);
}

const authHeaders = { Authorization: `token ${TOKEN}` };

async function api(path) {
  const res = await fetch(`${BASE}/api/v1${path}`, { headers: authHeaders });
  if (!res.ok) {
    throw new Error(`API ${path} -> ${res.status} ${res.statusText}`);
  }
  return res.json();
}

async function main() {
  const releases = await selectReleases();
  console.log(`Selected ${releases.length} release(s) to fetch.`);

  // Download records.jsonl plus every sidecar the shadow importers may need.
  const wanted = new Set([
    "records.jsonl",
    "release-manifest.json",
    "license-manifest.json",
    "ATTRIBUTION.md",
    "curation.json",
    "source-kaikki.json",
    "source-project-curation.json",
  ]);

  let totalBytes = 0;
  for (const release of releases) {
    const tag = release.tag_name;
    const outDir = join(process.cwd(), "data", "corpus", "downloads", tag);
    mkdirSync(outDir, { recursive: true });
    let releaseBytes = 0;
    for (const asset of release.assets ?? []) {
      if (!wanted.has(asset.name)) continue;
      const res = await fetch(asset.browser_download_url, { headers: authHeaders, redirect: "follow" });
      if (!res.ok) {
        throw new Error(`asset ${tag}/${asset.name} -> ${res.status}`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      writeFileSync(join(outDir, asset.name), buf);
      releaseBytes += buf.length;
    }
    totalBytes += releaseBytes;
    console.log(`  ${tag}: ${releaseBytes} bytes`);
  }
  console.log(`Done. ${releases.length} release(s), ${totalBytes} bytes total.`);
  console.log("The corpus loader searches data/corpus/downloads/ automatically.");
}

async function selectReleases() {
  if (TAG) {
    return [await api(`/repos/${REPO}/releases/tags/${encodeURIComponent(TAG)}`)];
  }
  if (!ALL) {
    const latest = await api(`/repos/${REPO}/releases?limit=1`);
    if (!Array.isArray(latest) || latest.length === 0) {
      throw new Error(`No releases found in ${REPO}.`);
    }
    return [latest[0]];
  }
  // --all: paginate through every release.
  const all = [];
  let page = 1;
  for (;;) {
    const batch = await api(`/repos/${REPO}/releases?limit=50&page=${page}`);
    if (!Array.isArray(batch) || batch.length === 0) break;
    all.push(...batch);
    if (batch.length < 50) break;
    page += 1;
    if (LIMIT > 0 && all.length >= LIMIT) break;
  }
  return LIMIT > 0 ? all.slice(0, LIMIT) : all;
}

function argValue(flag) {
  const index = process.argv.indexOf(flag);
  return index >= 0 && index + 1 < process.argv.length ? process.argv[index + 1] : undefined;
}

main().catch((error) => {
  console.error(`fetch-corpus-release failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
