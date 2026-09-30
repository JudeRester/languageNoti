import { describe, expect, it } from "vitest";
import { defaultAllowedWindowEnd, defaultAllowedWindowStart, defaultDailyTargetCount, defaultMaxPingsPerDay, defaultMinPingIntervalMinutes } from "../../src/domain/defaults.js";
import { describePilotSimulation, runSevenDaySimulation } from "../../src/pilot/simulation.js";
import type { CandidateVocabularyItem } from "../../src/carryover/types.js";

describe("runSevenDaySimulation", () => {
  it("simulates seven active days without backlog growth", () => {
    const result = runSevenDaySimulation({
      userId: "user_1",
      timezone: "Asia/Seoul",
      startDate: "2026-06-12",
      days: 7,
      settings: {
        userId: "user_1",
        dailyTargetCount: defaultDailyTargetCount,
        allowedWindowStart: defaultAllowedWindowStart,
        allowedWindowEnd: defaultAllowedWindowEnd,
        maxPingsPerDay: defaultMaxPingsPerDay,
        minPingIntervalMinutes: defaultMinPingIntervalMinutes,
        carryoverEnabled: true,
        reviewCount: 3,
      },
      vocabulary: makeVocabulary(40),
      dailyReviewRate: 0.4,
    });

    expect(result.days).toHaveLength(7);
    expect(result.violations).toHaveLength(0);
    expect(result.metrics.activeDays).toBe(7);
    expect(result.metrics.dailyExposureDeliveryRate).toBe(1);
    expect(result.metrics.allowedWindowViolations).toBe(0);
    expect(result.metrics.maxPingsViolations).toBe(0);
    expect(result.metrics.duplicateSendViolations).toBe(0);
    expect(result.metrics.carryoverStable).toBe(true);
    expect(result.metrics.mvpReady).toBe(true);
    expect(describePilotSimulation(result)).toContain("7-day pilot simulation");
  });

  it("reports failed batches and keeps readiness false", () => {
    const result = runSevenDaySimulation({
      userId: "user_1",
      timezone: "Asia/Seoul",
      startDate: "2026-06-12",
      days: 7,
      settings: {
        userId: "user_1",
        dailyTargetCount: defaultDailyTargetCount,
        allowedWindowStart: defaultAllowedWindowStart,
        allowedWindowEnd: defaultAllowedWindowEnd,
        maxPingsPerDay: defaultMaxPingsPerDay,
        minPingIntervalMinutes: defaultMinPingIntervalMinutes,
        carryoverEnabled: true,
        reviewCount: 3,
      },
      vocabulary: makeVocabulary(40),
      dailyReviewRate: 0.4,
      failedBatchSequencesByDay: {
        0: [1],
      },
    });

    expect(result.days[0]?.failedBatchCount).toBe(1);
    expect(result.events.some((event) => event.type === "exposure_batch_failed")).toBe(true);
    expect(result.metrics.dailyExposureDeliveryRate).toBeLessThan(1);
    expect(result.metrics.mvpReady).toBe(false);
  });
});

function makeVocabulary(count: number): CandidateVocabularyItem[] {
  return Array.from({ length: count }, (_, index) => {
    const sequence = index + 1;
    return {
      id: `vocab_${sequence}`,
      term: `word${sequence}`,
      meaning: `meaning${sequence}`,
      status: "active",
      createdAt: new Date(`2026-06-${String(Math.min(sequence, 28)).padStart(2, "0")}T00:00:00.000Z`),
      exposureCount: 0,
    };
  });
}
