import { describe, expect, it } from "vitest";
import { isPlaceholderExample } from "../../src/corpus/corpus-exposure-source.js";

describe("corpus exposure examples", () => {
  it("rejects generated meta sentences that do not demonstrate word usage", () => {
    expect(isPlaceholderExample("Dies ist ein Beispielsatz mit „vergessen“.")).toBe(true);
    expect(isPlaceholderExample("  Dies ist ein Beispielsatz mit „Haus“.")).toBe(true);
  });

  it("keeps actual usage examples", () => {
    expect(isPlaceholderExample("Ich habe deinen Namen vergessen.")).toBe(false);
    expect(isPlaceholderExample("Das Haus hat einen kleinen Garten.")).toBe(false);
  });

  it("only reads explicitly active releases for user-facing candidates", async () => {
    let sql = "";
    const prisma = {
      $queryRaw(strings: TemplateStringsArray) {
        sql = strings.join("?");
        return Promise.resolve([]);
      },
    };
    const { CorpusExposureSource } = await import("../../src/corpus/corpus-exposure-source.js");
    const source = new CorpusExposureSource(prisma as never);

    await source.listTopUnseenCandidates({
      userId: "user-1",
      learningProfileId: "profile-1",
      targetLanguage: "de",
      explanationLanguage: "ko",
      limit: 1,
    });

    expect(sql).toContain("r.status = 'active'");
    expect(sql).not.toContain("r.status = 'shadow'");
  });
});
