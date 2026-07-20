import { describe, expect, it } from "vitest";
import {
  parseReviewCallback,
  reviewAnswerCallback,
  reviewExitCallback,
  reviewHintCallback,
  reviewNextCallback,
} from "../../src/review/callback-data.js";

describe("review callback data", () => {
  it("formats and parses hint callbacks", () => {
    expect(reviewHintCallback("review_1", 2)).toBe("rv:h:review_1:2");
    expect(parseReviewCallback("rv:h:review_1:2")).toEqual({ kind: "hint", sessionId: "review_1", sequence: 2 });
  });

  it("formats and parses answer callbacks", () => {
    expect(reviewAnswerCallback("review_1", 2, "known")).toBe("rv:a:review_1:2:known");
    expect(parseReviewCallback("rv:a:review_1:2:known")).toEqual({
      kind: "answer",
      sessionId: "review_1",
      sequence: 2,
      result: "known",
    });
  });

  it("formats and parses Next callbacks", () => {
    expect(reviewNextCallback("review_1", 2)).toBe("rv:n:review_1:2");
    expect(parseReviewCallback("rv:n:review_1:2")).toEqual({
      kind: "next",
      sessionId: "review_1",
      sequence: 2,
    });
  });

  it("rejects malformed callbacks", () => {
    expect(parseReviewCallback("rv:a:review_1:2:bad")).toBeNull();
    expect(parseReviewCallback("rv:h::1")).toBeNull();
    expect(parseReviewCallback("rv:a::1:known")).toBeNull();
    expect(parseReviewCallback("rv:e:")).toBeNull();
    expect(parseReviewCallback("rv:n:review_1:0")).toBeNull();
    expect(parseReviewCallback("ex:r:batch_1")).toBeNull();
  });

  it("formats and parses exit callbacks", () => {
    expect(reviewExitCallback("review_1")).toBe("rv:e:review_1");
    expect(parseReviewCallback("rv:e:review_1")).toEqual({ kind: "exit", sessionId: "review_1" });
  });
});
