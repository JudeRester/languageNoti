import { describe, expect, it } from "vitest";
import type { UserSettingsRecord, VocabularyItemRecord } from "../../src/domain/types.js";
import { InMemoryExposurePlannerRepository } from "../../src/scheduler/in-memory-planner-repository.js";
import { calculateBatchSize, calculateScheduledTimes, describeExposurePlan, planExposureBatches } from "../../src/scheduler/planner.js";

const baseSettings: UserSettingsRecord = {
  userId: "user_1",
  dailyTargetCount: 10,
  allowedWindowStart: "09:00",
  allowedWindowEnd: "21:00",
  maxPingsPerDay: 2,
  minPingIntervalMinutes: 90,
  carryoverEnabled: true,
};

describe("schedule planner", () => {
  it("calculates batch sizes within the 3 to 8 range", () => {
    expect(calculateBatchSize(10, 2)).toBe(5);
    expect(calculateBatchSize(10, 3)).toBe(4);
    expect(calculateBatchSize(30, 3)).toBe(8);
    expect(calculateBatchSize(2, 2)).toBe(3);
  });

  it("plans two batches of five for the default settings", () => {
    const plan = planExposureBatches({
      userId: "user_1",
      timezone: "Asia/Seoul",
      learningDate: "2026-06-12",
      settings: baseSettings,
      candidates: makeVocabulary(10),
    });

    expect(plan.batchSize).toBe(5);
    expect(plan.policySnapshot).toEqual({
      allowedWindowStart: "09:00",
      allowedWindowEnd: "21:00",
      maxPingsPerDay: 2,
    });
    expect(plan.plannedCount).toBe(10);
    expect(plan.carryoverCandidateCount).toBe(0);
    expect(plan.batches).toHaveLength(2);
    expect(plan.batches[0]?.scheduledFor.toISOString()).toBe("2026-06-12T00:00:00.000Z");
    expect(plan.batches[1]?.scheduledFor.toISOString()).toBe("2026-06-12T06:00:00.000Z");
    expect(plan.batches[0]?.scheduledLocalTime).toBe("09:00");
    expect(plan.batches[1]?.scheduledLocalTime).toBe("15:00");
    expect(plan.batches[0]?.items).toHaveLength(5);
    expect(plan.batches[1]?.items).toHaveLength(5);
    expect(plan.diagnostics).toMatchObject({
      requestedTargetCount: 10,
      availableCandidateCount: 10,
      effectivePingCount: 2,
      capacityWordCount: 10,
      reasons: [],
    });
  });

  it("caps large daily targets by max ping and max batch size", () => {
    const plan = planExposureBatches({
      userId: "user_1",
      timezone: "Asia/Seoul",
      learningDate: "2026-06-12",
      settings: { ...baseSettings, dailyTargetCount: 30, maxPingsPerDay: 3 },
      candidates: makeVocabulary(30),
    });

    expect(plan.batchSize).toBe(8);
    expect(plan.batches).toHaveLength(3);
    expect(plan.plannedCount).toBe(24);
    expect(plan.carryoverCandidateCount).toBe(6);
    expect(plan.carryoverCandidates.map((item) => item.id)).toEqual(["vocab_25", "vocab_26", "vocab_27", "vocab_28", "vocab_29", "vocab_30"]);
    expect(plan.diagnostics.reasons).toContain("capacity_limited");
  });

  it("plans only available candidates when words are scarce", () => {
    const plan = planExposureBatches({
      userId: "user_1",
      timezone: "Asia/Seoul",
      learningDate: "2026-06-12",
      settings: baseSettings,
      candidates: makeVocabulary(3),
    });

    expect(plan.batches).toHaveLength(1);
    expect(plan.plannedCount).toBe(3);
    expect(plan.carryoverCandidateCount).toBe(0);
    expect(plan.diagnostics.reasons).toContain("insufficient_candidates");
  });

  it("rejects overnight windows", () => {
    expect(() =>
      calculateScheduledTimes({
        learningDate: "2026-06-12",
        timezone: "Asia/Seoul",
        start: "21:00",
        end: "09:00",
        count: 2,
      }),
    ).toThrow(/Overnight/);
  });

  it("persists plans idempotently by idempotency key", async () => {
    const repository = new InMemoryExposurePlannerRepository();
    const plan = planExposureBatches({
      userId: "user_1",
      timezone: "Asia/Seoul",
      learningDate: "2026-06-12",
      settings: baseSettings,
      candidates: makeVocabulary(10),
    });

    expect(await repository.persistExposurePlan(plan)).toMatchObject({ createdBatches: plan.batches, skippedExistingCount: 0 });
    expect(await repository.persistExposurePlan(plan)).toMatchObject({ createdBatches: [], skippedExistingCount: 2 });
    expect(repository.count()).toBe(2);
  });

  it("describes dry-run plans in a readable format", () => {
    const plan = planExposureBatches({
      userId: "user_1",
      timezone: "Asia/Seoul",
      learningDate: "2026-06-12",
      settings: baseSettings,
      candidates: makeVocabulary(2),
    });

    expect(describeExposurePlan(plan)).toContain("#1");
    expect(describeExposurePlan(plan)).toContain("word1");
  });
});

function makeVocabulary(count: number): VocabularyItemRecord[] {
  return Array.from({ length: count }, (_, index) => {
    const sequence = index + 1;
    return {
      id: `vocab_${sequence}`,
      userId: "user_1",
      term: `word${sequence}`,
      normalizedTerm: `word${sequence}`,
      meaning: `meaning${sequence}`,
      status: "active",
    };
  });
}
