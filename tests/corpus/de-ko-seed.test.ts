import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

// The corpus utilities are executable ESM scripts and intentionally remain outside src/.
// @ts-expect-error JavaScript script module has no declaration file.
import { auditSeed, defaultSeedRoot } from "../../scripts/audit-de-ko-corpus-seed.mjs";
// @ts-expect-error JavaScript script module has no declaration file.
import { assertReleaseChecksum, prepareShadowRows, runImport } from "../../scripts/import-de-ko-corpus-shadow.mjs";

const temporaryRoots: string[] = [];
afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("German-Korean corpus seed", () => {
  it("audits 30 internal-only, unreviewed senses", async () => {
    const result = await auditSeed();
    expect(result).toMatchObject({
      releaseStatus: "internal", lexemes: 24, senses: 30, glosses: 60, examples: 30,
      cefrAnnotations: 30, reviewStatus: "unreviewed", externalHumanReview: false, license: "CC-BY-SA-4.0"
    });
  });

  it("keeps dry-run database-free and shadow-only", async () => {
    const result = await runImport();
    expect(result).toMatchObject({ mode: "dry-run", databaseWrites: 0, seedReleaseStatus: "internal", releaseStatus: "shadow" });
  });

  it("rejects an artifact whose bytes no longer match the release checksum", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "langti-de-ko-seed-"));
    temporaryRoots.push(root);
    await cp(defaultSeedRoot, root, { recursive: true });
    const recordsPath = path.join(root, "records.jsonl");
    await writeFile(recordsPath, (await readFile(recordsPath, "utf8")) + "\n");
    await expect(auditSeed(root)).rejects.toThrow("records byte count mismatch");
  });

  it("rejects an existing release with a different checksum", () => {
    expect(() => assertReleaseChecksum({ releaseKey: "r1", artifactSha256: "a" }, "b"))
      .toThrow("Immutable corpus release checksum mismatch");
    expect(() => assertReleaseChecksum({ releaseKey: "r1", artifactSha256: "a" }, "a")).not.toThrow();
  });

  it("maps seed data only to unreviewed corpus shadow rows", async () => {
    const first = JSON.parse((await readFile(path.join(defaultSeedRoot, "records.jsonl"), "utf8")).split("\n")[0]!);
    const row = prepareShadowRows(first);
    expect(row.cefrLevel).toBeNull();
    expect(row.senses.length).toBeGreaterThan(0);
    expect(row.senses.every((sense: { cefrLevel: string | null }) => sense.cefrLevel === null)).toBe(true);
    expect(
      row.senses.every((sense: { data: { cefrAnnotation?: { method?: string; target?: { type?: string } } } }) =>
        sense.data.cefrAnnotation?.method === "derived" && sense.data.cefrAnnotation?.target?.type === "sense"
      )
    ).toBe(true);
    expect(row.senses.flatMap((sense: { glosses: Array<{ reviewStatus: string }> }) => sense.glosses))
      .toSatisfy((glosses: Array<{ reviewStatus: string }>) => glosses.every((gloss) => gloss.reviewStatus === "unreviewed"));
    expect(row).not.toHaveProperty("vocabulary");
  });
});
