import { describe, expect, it } from "vitest";

// @ts-expect-error JavaScript script module has no declaration file.
import { validateRecordExamples } from "../../scripts/corpus-example-contract.mjs";
// @ts-expect-error JavaScript script module has no declaration file.
import { validateBatchRelease } from "../../scripts/import-corpus-batch-shadow.mjs";

function recordWithExample() {
  return {
    schemaVersion: "2.0.0",
    recordType: "lexeme",
    revisionId: "release-2:lexeme:haus",
    lexemeId: "lexeme:haus",
    quality: { status: "research-only" },
    attributes: { projectReview: { externalHumanReview: false } },
    senses: [
      {
        id: "sense:haus",
        exampleIds: ["example:haus"],
      },
    ],
    examples: [
      {
        id: "example:haus",
        language: "de",
        text: "Das Haus hat einen kleinen Garten.",
        senseIds: ["sense:haus"],
        contentKind: "authentic",
        reviewStatus: "source",
        provenanceRefs: ["provenance:example:haus"],
        pii: {
          classification: "none",
          reviewStatus: "pending",
          evidenceRefs: ["provenance:example:haus"],
        },
      },
    ],
    provenance: [{ id: "provenance:example:haus" }],
  };
}

describe("corpus example contract", () => {
  it("accepts a sense without an example", () => {
    const record = recordWithExample();
    record.senses[0]!.exampleIds = [];
    record.examples = [];

    expect(validateRecordExamples(record)).toEqual({ senses: 1, examples: 0 });
    expect(() =>
      validateBatchRelease({ schemaVersion: "2.0.0", releaseId: "release-2" }, [record]),
    ).not.toThrow();
  });

  it("accepts a provenance-backed source example with matching references", () => {
    expect(validateRecordExamples(recordWithExample())).toEqual({ senses: 1, examples: 1 });
  });

  it("blocks meta example placeholders at the batch import gate", () => {
    const record = recordWithExample();
    record.examples[0]!.text = "Dies ist ein Beispielsatz mit „Haus“.";

    expect(() =>
      validateBatchRelease({ schemaVersion: "2.0.0", releaseId: "release-2" }, [record]),
    ).toThrow("forbidden example placeholder");
  });

  it("blocks dangling and asymmetric example references", () => {
    const dangling = recordWithExample();
    dangling.senses[0]!.exampleIds = ["example:missing"];
    expect(() => validateRecordExamples(dangling)).toThrow("dangling example ID");

    const asymmetric = recordWithExample();
    asymmetric.examples[0]!.senseIds = ["sense:missing"];
    expect(() => validateRecordExamples(asymmetric)).toThrow("example reverse reference missing");
  });

  it("requires resolvable provenance and a valid PII assessment", () => {
    const missingProvenance = recordWithExample();
    missingProvenance.examples[0]!.provenanceRefs = ["provenance:missing"];
    expect(() => validateRecordExamples(missingProvenance)).toThrow("unknown provenance ID");

    const badPii = recordWithExample();
    badPii.examples[0]!.pii.reviewStatus = "unchecked";
    expect(() => validateRecordExamples(badPii)).toThrow("invalid PII review status");
  });
});
