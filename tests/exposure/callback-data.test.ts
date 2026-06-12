import { describe, expect, it } from "vitest";
import { parseExposureCallback } from "../../src/exposure/callback-data.js";

describe("parseExposureCallback", () => {
  it("parses review callbacks", () => {
    expect(parseExposureCallback("ex:r:batch_1")).toEqual({ kind: "review", batchId: "batch_1" });
  });

  it("parses read-only callbacks", () => {
    expect(parseExposureCallback("ex:read:batch_1")).toEqual({ kind: "read", batchId: "batch_1" });
  });

  it("rejects non-exposure callbacks", () => {
    expect(parseExposureCallback("rv:h:review_1:1")).toBeNull();
  });

  it("rejects empty batch ids", () => {
    expect(parseExposureCallback("ex:r:")).toBeNull();
    expect(parseExposureCallback("ex:read:")).toBeNull();
  });
});
