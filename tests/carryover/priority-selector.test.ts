import { describe, expect, it } from "vitest";
import { buildTodaySummary, selectNextExposureCandidates } from "../../src/carryover/priority-selector.js";
import type { CandidateVocabularyItem, CarryoverItem, ReviewSignal } from "../../src/carryover/types.js";

describe("selectNextExposureCandidates", () => {
  it("orders carryover, weak review, new, and long-unexposed items", () => {
    const selection = selectNextExposureCandidates({
      dailyTargetCount: 10,
      carryoverItems: [{ vocabularyItemId: "v3", reason: "not_exposed" }],
      reviewSignals: [{ vocabularyItemId: "v2", result: "unknown", answeredAt: new Date("2026-06-12T00:00:00.000Z") }],
      vocabulary: [
        item("v1", { createdAt: new Date("2026-06-10T00:00:00.000Z") }),
        item("v2", { lastExposedAt: new Date("2026-06-11T00:00:00.000Z") }),
        item("v3", { lastExposedAt: new Date("2026-06-11T00:00:00.000Z") }),
        item("v4", { lastExposedAt: new Date("2026-06-01T00:00:00.000Z") }),
      ],
    });

    expect(selection.todayCandidates.map((candidate) => candidate.id)).toEqual(["v3", "v2", "v1", "v4"]);
    expect(selection.candidates).toEqual(selection.todayCandidates);
  });

  it("separates carryover beyond twice the daily target into backlog", () => {
    const carryoverItems: CarryoverItem[] = Array.from({ length: 25 }, (_, index) => ({
      vocabularyItemId: `v${index + 1}`,
      reason: "not_exposed",
    }));
    const vocabulary = Array.from({ length: 25 }, (_, index) => item(`v${index + 1}`));
    const selection = selectNextExposureCandidates({
      dailyTargetCount: 10,
      carryoverItems,
      reviewSignals: [],
      vocabulary,
    });

    expect(selection.todayCandidates).toHaveLength(10);
    expect(selection.activeCarryoverCount).toBe(10);
    expect(selection.backlogCount).toBe(5);
    expect(selection.todayCandidates.map((candidate) => candidate.id)).toEqual(
      Array.from({ length: 10 }, (_, index) => `v${index + 1}`),
    );
    expect(selection.activeCarryoverCandidates.map((candidate) => candidate.id)).toEqual(
      Array.from({ length: 10 }, (_, index) => `v${index + 11}`),
    );
  });

  it("ignores archived vocabulary", () => {
    const selection = selectNextExposureCandidates({
      dailyTargetCount: 10,
      carryoverItems: [{ vocabularyItemId: "v1", reason: "not_exposed" }],
      reviewSignals: [],
      vocabulary: [item("v1", { status: "archived" })],
    });

    expect(selection.candidates).toEqual([]);
  });

  it("prioritizes unknown review signals before unsure signals", () => {
    const reviewSignals: ReviewSignal[] = [
      { vocabularyItemId: "v1", result: "unsure", answeredAt: new Date("2026-06-12T00:10:00.000Z") },
      { vocabularyItemId: "v2", result: "unknown", answeredAt: new Date("2026-06-12T00:00:00.000Z") },
    ];
    const selection = selectNextExposureCandidates({
      dailyTargetCount: 10,
      carryoverItems: [],
      reviewSignals,
      vocabulary: [item("v1", { lastExposedAt: new Date("2026-06-11T00:00:00.000Z") }), item("v2", { lastExposedAt: new Date("2026-06-11T00:00:00.000Z") })],
    });

    expect(selection.todayCandidates.map((candidate) => candidate.id)).toEqual(["v2", "v1"]);
  });
});

describe("buildTodaySummary", () => {
  it("builds a today summary using gentle carryover labels", () => {
    expect(
      buildTodaySummary({
        learningDate: "2026-06-12",
        targetCount: 10,
        exposedCount: 6,
        reviewedCount: 2,
        carryoverCount: 4,
        backlogCount: 1,
        userStatus: "active",
        activeVocabularyCount: 30,
      }),
    ).toMatchObject({
      targetCount: 10,
      exposedCount: 6,
      carryoverCount: 4,
      backlogCount: 1,
    });
  });
});

function item(id: string, overrides: Partial<CandidateVocabularyItem> = {}): CandidateVocabularyItem {
  return {
    id,
    term: id,
    meaning: `${id} meaning`,
    status: "active",
    ...overrides,
  };
}
