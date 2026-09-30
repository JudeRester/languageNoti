import type { UserSettingsRecord, VocabularyItemRecord } from "../domain/types.js";
import {
  buildBatchIdempotencyKey,
  calculateMaxSlotsInWindow,
  localDateTimeToUtc,
  minutesSinceMidnight,
  type LocalDate,
  type LocalTime,
  validateAllowedWindow,
} from "../time/local-date.js";

export const minBatchSize = 3;
export const maxBatchSize = 8;

export type PlannerVocabularyCandidate = Pick<VocabularyItemRecord, "id" | "term" | "meaning">;

export type ExposurePlanInput = {
  userId: string;
  timezone: string;
  learningDate: LocalDate;
  planningInstant: Date;
  settings: Pick<
    UserSettingsRecord,
    "dailyTargetCount" | "allowedWindowStart" | "allowedWindowEnd" | "maxPingsPerDay" | "minPingIntervalMinutes"
  > & { batchSizeOverride?: number | null };
  candidates: PlannerVocabularyCandidate[];
  /** Optional per-slot jitter in minutes (default 0 = deterministic slots). */
  jitterMinutes?: number;
  /** Optional injectable random source for deterministic jitter in tests. */
  random?: () => number;
};

export type PlannedExposureBatch = {
  sequence: number;
  idempotencyKey: string;
  learningDate: LocalDate;
  scheduledFor: Date;
  scheduledLocalTime: LocalTime;
  items: PlannerVocabularyCandidate[];
};

export type ExposurePlan = {
  userId: string;
  learningDate: LocalDate;
  policySnapshot: {
    allowedWindowStart: LocalTime;
    allowedWindowEnd: LocalTime;
    maxPingsPerDay: number;
  };
  batchSize: number;
  plannedCount: number;
  carryoverCandidateCount: number;
  carryoverCandidates: PlannerVocabularyCandidate[];
  backlogCandidates: PlannerVocabularyCandidate[];
  diagnostics: {
    requestedTargetCount: number;
    availableCandidateCount: number;
    configuredSlotCount: number;
    elapsedSlotCount: number;
    effectivePingCount: number;
    capacityWordCount: number;
    reasons: string[];
  };
  batches: PlannedExposureBatch[];
};

export function planExposureBatches(input: ExposurePlanInput): ExposurePlan {
  validatePlannerInput(input);

  const batchSize = calculateBatchSize(input.settings.dailyTargetCount, input.settings.maxPingsPerDay, input.settings.batchSizeOverride);
  const targetCandidates = input.candidates.slice(0, input.settings.dailyTargetCount);
  const reasons: string[] = [];
  const maxSlots = calculateMaxSlotsInWindow({
    window: {
      start: input.settings.allowedWindowStart,
      end: input.settings.allowedWindowEnd,
    },
    minIntervalMinutes: input.settings.minPingIntervalMinutes,
    maxPingsPerDay: input.settings.maxPingsPerDay,
  });
  const configuredSlotCount = Math.min(input.settings.maxPingsPerDay, maxSlots);
  const scheduledTimes = calculateScheduledTimes({
    learningDate: input.learningDate,
    timezone: input.timezone,
    start: input.settings.allowedWindowStart,
    end: input.settings.allowedWindowEnd,
    count: configuredSlotCount,
    ...(input.jitterMinutes !== undefined ? { jitterMinutes: input.jitterMinutes } : {}),
    ...(input.random !== undefined ? { random: input.random } : {}),
  });
  const futureScheduledTimes = scheduledTimes.filter(
    (slot) => slot.scheduledFor.getTime() > input.planningInstant.getTime(),
  );
  const elapsedSlotCount = scheduledTimes.length - futureScheduledTimes.length;
  const requiredBatches = batchSize > 0 ? Math.ceil(targetCandidates.length / batchSize) : 0;
  const selectedScheduledTimes = futureScheduledTimes.slice(0, requiredBatches);
  const effectivePingCount = selectedScheduledTimes.length;
  const capacityWordCount = batchSize * effectivePingCount;
  if (input.candidates.length < input.settings.dailyTargetCount) {
    reasons.push("insufficient_candidates");
  }
  if (targetCandidates.length > 0 && elapsedSlotCount > 0) {
    reasons.push("elapsed_slots_excluded");
  }
  if (targetCandidates.length > 0 && configuredSlotCount > 0 && futureScheduledTimes.length === 0) {
    reasons.push("no_future_slots");
  }
  if (targetCandidates.length > capacityWordCount) {
    reasons.push("capacity_limited");
  }
  const plannedCandidates = targetCandidates.slice(0, capacityWordCount);
  const carryoverCandidates = targetCandidates.slice(capacityWordCount);

  const batches = selectedScheduledTimes.map((slot, index) => {
    const sequence = slot.sequence;
    const start = index * batchSize;
    const items = plannedCandidates.slice(start, start + batchSize);

    return {
      sequence,
      idempotencyKey: buildBatchIdempotencyKey({
        userId: input.userId,
        learningDate: input.learningDate,
        sequence,
      }),
      learningDate: input.learningDate,
      scheduledFor: slot.scheduledFor,
      scheduledLocalTime: slot.localTime,
      items,
    };
  });

  const plannedCount = batches.reduce((sum, batch) => sum + batch.items.length, 0);

  return {
    userId: input.userId,
    learningDate: input.learningDate,
    policySnapshot: {
      allowedWindowStart: input.settings.allowedWindowStart,
      allowedWindowEnd: input.settings.allowedWindowEnd,
      maxPingsPerDay: input.settings.maxPingsPerDay,
    },
    batchSize,
    plannedCount,
    carryoverCandidateCount: carryoverCandidates.length,
    carryoverCandidates,
    backlogCandidates: [],
    diagnostics: {
      requestedTargetCount: input.settings.dailyTargetCount,
      availableCandidateCount: input.candidates.length,
      configuredSlotCount,
      elapsedSlotCount,
      effectivePingCount,
      capacityWordCount,
      reasons,
    },
    batches,
  };
}

export function calculateBatchSize(dailyTargetCount: number, maxPingsPerDay: number, override?: number | null): number {
  if (override !== undefined && override !== null) {
    if (override <= 0) {
      return 0;
    }
    return clamp(override, minBatchSize, maxBatchSize);
  }
  if (dailyTargetCount <= 0 || maxPingsPerDay <= 0) {
    return 0;
  }

  return clamp(Math.ceil(dailyTargetCount / maxPingsPerDay), minBatchSize, maxBatchSize);
}

export function calculateScheduledTimes(input: {
  learningDate: LocalDate;
  timezone: string;
  start: LocalTime;
  end: LocalTime;
  count: number;
  /**
   * Maximum absolute random offset, in minutes, applied to each base slot.
   * Defaults to 0, which reproduces the deterministic evenly-spaced schedule
   * exactly (existing behavior). When > 0, each slot is nudged by a value in
   * [-jitterMinutes, +jitterMinutes], then clamped so it never leaves the
   * window and never crosses a neighboring slot (order and spacing lower bound
   * are preserved).
   */
  jitterMinutes?: number;
  /**
   * Injectable uniform random source in [0, 1). Defaults to Math.random.
   * Tests pass a deterministic sequence so jittered schedules are verifiable.
   */
  random?: () => number;
}): Array<{ sequence: number; localTime: LocalTime; scheduledFor: Date }> {
  validateAllowedWindow({ start: input.start, end: input.end });
  if (input.count <= 0) {
    return [];
  }

  const startMinutes = minutesSinceMidnight(input.start);
  const endMinutes = minutesSinceMidnight(input.end);
  const windowMinutes = endMinutes - startMinutes;
  const interval = input.count === 1 ? 0 : Math.floor(windowMinutes / input.count);

  const jitterMinutes = Math.max(0, Math.floor(input.jitterMinutes ?? 0));
  const random = input.random ?? Math.random;

  // Base slots first, then apply clamped jitter in a second pass so each slot's
  // clamp can reference its already-placed previous neighbor. This keeps slots
  // strictly ordered and inside [startMinutes, endMinutes].
  const baseMinutes = Array.from({ length: input.count }, (_, index) => startMinutes + interval * index);

  const placedMinutes: number[] = [];
  for (let index = 0; index < input.count; index += 1) {
    const base = baseMinutes[index] ?? startMinutes;
    let scheduled = base;
    if (jitterMinutes > 0) {
      // offset in [-jitterMinutes, +jitterMinutes]
      const offset = Math.round((random() * 2 - 1) * jitterMinutes);
      scheduled = base + offset;
    }
    // Never leave the window.
    const upperBound = index === input.count - 1 ? endMinutes : (baseMinutes[index + 1] ?? endMinutes);
    // Never cross the previous placed slot (keep ordering); allow equal only at start.
    const lowerBound = index === 0 ? startMinutes : (placedMinutes[index - 1] ?? startMinutes) + 1;
    scheduled = Math.min(upperBound, Math.max(lowerBound, scheduled));
    // Guard against lowerBound exceeding upperBound in degenerate tiny windows.
    if (scheduled > upperBound) {
      scheduled = upperBound;
    }
    placedMinutes.push(scheduled);
  }

  return placedMinutes.map((scheduledMinutes, index) => {
    const localTime = toLocalTime(scheduledMinutes);
    return {
      sequence: index + 1,
      localTime,
      scheduledFor: localDateTimeToUtc(input.learningDate, localTime, input.timezone),
    };
  });
}

export function describeExposurePlan(plan: ExposurePlan): string {
  if (plan.batches.length === 0) {
    return "No exposure batches planned.";
  }

  return plan.batches
    .map((batch) => {
      const terms = batch.items.map((item) => item.term).join(", ");
      return `#${batch.sequence} ${batch.scheduledLocalTime} ${batch.scheduledFor.toISOString()} (${batch.items.length}): ${terms}`;
    })
    .join("\n");
}

function validatePlannerInput(input: ExposurePlanInput): void {
  if (Number.isNaN(input.planningInstant.getTime())) {
    throw new Error("planningInstant must be a valid Date.");
  }
  if (input.settings.dailyTargetCount < 0) {
    throw new Error("dailyTargetCount must be greater than or equal to 0.");
  }
  if (input.settings.maxPingsPerDay < 0) {
    throw new Error("maxPingsPerDay must be greater than or equal to 0.");
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function toLocalTime(minutes: number): LocalTime {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}` as LocalTime;
}
