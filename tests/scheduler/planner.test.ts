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
  reviewCount: 3,
};

const beforeFirstSlot = new Date("2026-06-11T23:59:59.999Z");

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
      planningInstant: beforeFirstSlot,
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
      planningInstant: beforeFirstSlot,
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
      planningInstant: beforeFirstSlot,
      settings: baseSettings,
      candidates: makeVocabulary(3),
    });

    expect(plan.batches).toHaveLength(1);
    expect(plan.plannedCount).toBe(3);
    expect(plan.carryoverCandidateCount).toBe(0);
    expect(plan.diagnostics.reasons).toContain("insufficient_candidates");
  });

  it("excludes elapsed slots without moving or compressing the remaining schedule", () => {
    const plan = planExposureBatches({
      userId: "user_1",
      timezone: "Asia/Seoul",
      learningDate: "2026-06-12",
      planningInstant: new Date("2026-06-12T01:00:00.000Z"),
      settings: baseSettings,
      candidates: makeVocabulary(10),
    });

    expect(plan.batches).toHaveLength(1);
    expect(plan.batches[0]).toMatchObject({
      sequence: 2,
      idempotencyKey: "exposure:user_1:2026-06-12:2",
      scheduledLocalTime: "15:00",
      scheduledFor: new Date("2026-06-12T06:00:00.000Z"),
    });
    expect(plan.plannedCount).toBe(5);
    expect(plan.carryoverCandidateCount).toBe(5);
    expect(plan.diagnostics).toMatchObject({
      configuredSlotCount: 2,
      elapsedSlotCount: 1,
      effectivePingCount: 1,
      capacityWordCount: 5,
      reasons: ["elapsed_slots_excluded", "capacity_limited"],
    });
  });

  it("uses an arbitrary user window instead of treating 09:00 as a planner cutoff", () => {
    const plan = planExposureBatches({
      userId: "user_1",
      timezone: "Asia/Seoul",
      learningDate: "2026-06-12",
      planningInstant: new Date("2026-06-12T05:00:00.000Z"),
      settings: {
        ...baseSettings,
        allowedWindowStart: "13:00",
        allowedWindowEnd: "19:00",
      },
      candidates: makeVocabulary(10),
    });

    expect(plan.batches).toHaveLength(1);
    expect(plan.batches[0]).toMatchObject({
      sequence: 2,
      scheduledLocalTime: "16:00",
      scheduledFor: new Date("2026-06-12T07:00:00.000Z"),
    });
  });

  it("returns a time-exhausted plan only when no configured future slot remains", () => {
    const plan = planExposureBatches({
      userId: "user_1",
      timezone: "Asia/Seoul",
      learningDate: "2026-06-12",
      planningInstant: new Date("2026-06-12T07:00:00.000Z"),
      settings: baseSettings,
      candidates: makeVocabulary(10),
    });

    expect(plan.batches).toEqual([]);
    expect(plan.plannedCount).toBe(0);
    expect(plan.carryoverCandidateCount).toBe(10);
    expect(plan.diagnostics).toMatchObject({
      configuredSlotCount: 2,
      elapsedSlotCount: 2,
      effectivePingCount: 0,
      capacityWordCount: 0,
      reasons: ["elapsed_slots_excluded", "no_future_slots", "capacity_limited"],
    });
  });

  it("treats a slot exactly at the planning instant as elapsed", () => {
    const plan = planExposureBatches({
      userId: "user_1",
      timezone: "Asia/Seoul",
      learningDate: "2026-06-12",
      planningInstant: new Date("2026-06-12T06:00:00.000Z"),
      settings: baseSettings,
      candidates: makeVocabulary(10),
    });

    expect(plan.batches).toEqual([]);
    expect(plan.diagnostics.reasons).toContain("no_future_slots");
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

  it("produces the exact deterministic schedule when jitterMinutes is 0 (default off)", () => {
    const withoutJitter = calculateScheduledTimes({
      learningDate: "2026-06-12",
      timezone: "Asia/Seoul",
      start: "09:00",
      end: "21:00",
      count: 2,
    });
    const withZeroJitter = calculateScheduledTimes({
      learningDate: "2026-06-12",
      timezone: "Asia/Seoul",
      start: "09:00",
      end: "21:00",
      count: 2,
      jitterMinutes: 0,
      random: () => 0.99,
    });
    expect(withoutJitter.map((s) => s.localTime)).toEqual(["09:00", "15:00"]);
    // jitterMinutes 0 ignores the random source entirely.
    expect(withZeroJitter.map((s) => s.localTime)).toEqual(["09:00", "15:00"]);
  });

  it("applies deterministic jitter within the requested magnitude using an injected random source", () => {
    // random()=1.0 -> offset +jitter; random()=0.0 -> offset -jitter.
    const randoms = [1.0, 0.0];
    let i = 0;
    const slots = calculateScheduledTimes({
      learningDate: "2026-06-12",
      timezone: "Asia/Seoul",
      start: "09:00",
      end: "21:00",
      count: 2,
      jitterMinutes: 30,
      random: () => randoms[i++] ?? 0.5,
    });
    // Slot 1 base 09:00 + 30 = 09:30 (clamped below the next base 15:00).
    // Slot 2 base 15:00 - 30 = 14:30 (>= slot1+1, <= window end 21:00).
    expect(slots[0]?.localTime).toBe("09:30");
    expect(slots[1]?.localTime).toBe("14:30");
  });

  it("clamps jitter so slots never leave the window or cross neighbors", () => {
    // Extreme offsets: try to push slot 1 far past its neighbor and slot 2 past the end.
    const slots = calculateScheduledTimes({
      learningDate: "2026-06-12",
      timezone: "Asia/Seoul",
      start: "09:00",
      end: "21:00",
      count: 2,
      jitterMinutes: 600, // larger than the whole window
      random: () => 1.0, // always +max offset
    });
    const m0 = minutesOf(slots[0]?.localTime ?? "00:00");
    const m1 = minutesOf(slots[1]?.localTime ?? "00:00");
    // Inside window [09:00=540, 21:00=1260], strictly ordered.
    expect(m0).toBeGreaterThanOrEqual(540);
    expect(m1).toBeLessThanOrEqual(1260);
    expect(m1).toBeGreaterThan(m0);
  });

  it("passes jitter through planExposureBatches to produce jittered batch times", () => {
    const plan = planExposureBatches({
      userId: "user_1",
      timezone: "Asia/Seoul",
      learningDate: "2026-06-12",
      planningInstant: beforeFirstSlot,
      settings: baseSettings,
      candidates: makeVocabulary(10),
      jitterMinutes: 30,
      random: () => 1.0, // +30 on each slot
    });
    // Slot 1: 09:00 + 30 = 09:30; slot 2: 15:00 + 30 = 15:30.
    expect(plan.batches[0]?.scheduledLocalTime).toBe("09:30");
    expect(plan.batches[1]?.scheduledLocalTime).toBe("15:30");
  });

  it("persists plans idempotently by idempotency key", async () => {
    const repository = new InMemoryExposurePlannerRepository();
    const plan = planExposureBatches({
      userId: "user_1",
      timezone: "Asia/Seoul",
      learningDate: "2026-06-12",
      planningInstant: beforeFirstSlot,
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
      planningInstant: beforeFirstSlot,
      settings: baseSettings,
      candidates: makeVocabulary(2),
    });

    expect(describeExposurePlan(plan)).toContain("#1");
    expect(describeExposurePlan(plan)).toContain("word1");
  });
});

function minutesOf(localTime: string): number {
  const [h, m] = localTime.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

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
