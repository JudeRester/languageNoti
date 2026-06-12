import { describe, expect, it } from "vitest";
import type { ExposureSenderRunResult } from "../../src/exposure/sender-runner.js";
import { shouldFailForSenderRun } from "../../src/jobs/sender-run-exit.js";

describe("sender run exit helpers", () => {
  it("does not fail clean sender runs", () => {
    expect(shouldFailForSenderRun(makeResult({ unrecordedCount: 0 }))).toBe(false);
  });

  it("fails sender runs with unrecorded outcomes", () => {
    expect(shouldFailForSenderRun(makeResult({ unrecordedCount: 1 }))).toBe(true);
  });
});

function makeResult(overrides: Partial<ExposureSenderRunResult> = {}): ExposureSenderRunResult {
  return {
    attemptedBatchCount: 0,
    sentCount: 0,
    failedCount: 0,
    unrecordedCount: 0,
    noDueBatch: true,
    outcomes: [],
    ...overrides,
  };
}
