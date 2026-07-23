import type { UserSettingsRecord } from "../domain/types.js";
import { planExposureBatches } from "../scheduler/planner.js";
import { selectNextExposureCandidates } from "../carryover/priority-selector.js";
import type { CandidateVocabularyItem, CarryoverItem, ReviewSignal } from "../carryover/types.js";
import { localDateTimeToUtc, type LocalDate } from "../time/local-date.js";

export type PilotSimulationInput = {
  userId: string;
  timezone: string;
  startDate: LocalDate;
  days: number;
  settings: UserSettingsRecord;
  vocabulary: CandidateVocabularyItem[];
  dailyReviewRate?: number;
  pauseDayOffsets?: number[];
  failedBatchSequencesByDay?: Record<number, number[]>;
};

export type PilotDayResult = {
  day: number;
  learningDate: LocalDate;
  plannedBatchCount: number;
  plannedWordCount: number;
  sentBatchCount: number;
  sentWordCount: number;
  failedBatchCount: number;
  reviewedCount: number;
  knownCount: number;
  unsureCount: number;
  unknownCount: number;
  activeCarryoverCount: number;
  backlogCount: number;
  deliveryRate: number;
  reviewStartRate: number;
  paused: boolean;
};

export type PilotSimulationResult = {
  days: PilotDayResult[];
  metrics: PilotMetrics;
  events: PilotEvent[];
  violations: ReadinessViolation[];
};

export type PilotMetrics = {
  dailyExposureDeliveryRate: number;
  exposureCompletionProxy: number;
  reviewStartRate: number;
  reviewAnswerCompletionRate: number;
  carryoverStable: boolean;
  mvpReady: boolean;
  activeDays: number;
  allowedWindowViolations: number;
  maxPingsViolations: number;
  duplicateSendViolations: number;
};

export type PilotEventType =
  | "exposure_batch_planned"
  | "exposure_batch_sent"
  | "exposure_batch_failed"
  | "review_started"
  | "review_answered"
  | "carryover_created"
  | "user_paused";

export type PilotEvent = {
  type: PilotEventType;
  learningDate: LocalDate;
  batchSequence?: number;
  vocabularyItemId?: string;
  result?: ReviewSignal["result"];
};

export type ReadinessViolation = {
  type: "allowed_window" | "max_pings_per_day" | "duplicate_send" | "backlog_growth" | "backlog_limit";
  learningDate?: LocalDate;
  detail: string;
};

export function runSevenDaySimulation(input: PilotSimulationInput): PilotSimulationResult {
  const days: PilotDayResult[] = [];
  const events: PilotEvent[] = [];
  const violations: ReadinessViolation[] = [];
  let vocabulary = input.vocabulary;
  let carryoverItems: CarryoverItem[] = [];
  let reviewSignals: ReviewSignal[] = [];
  const sentIdempotencyKeys = new Set<string>();
  const pauseDayOffsets = new Set(input.pauseDayOffsets ?? []);

  for (let day = 0; day < input.days; day += 1) {
    const learningDate = addDays(input.startDate, day);
    const paused = pauseDayOffsets.has(day);
    if (paused) {
      events.push({ type: "user_paused", learningDate });
      days.push({
        day: day + 1,
        learningDate,
        plannedBatchCount: 0,
        plannedWordCount: 0,
        sentBatchCount: 0,
        sentWordCount: 0,
        failedBatchCount: 0,
        reviewedCount: 0,
        knownCount: 0,
        unsureCount: 0,
        unknownCount: 0,
        activeCarryoverCount: carryoverItems.length,
        backlogCount: 0,
        deliveryRate: 0,
        reviewStartRate: 0,
        paused: true,
      });
      continue;
    }

    const selection = selectNextExposureCandidates({
      dailyTargetCount: input.settings.dailyTargetCount,
      carryoverItems,
      reviewSignals,
      vocabulary,
    });
    const plan = planExposureBatches({
      userId: input.userId,
      timezone: input.timezone,
      learningDate,
      planningInstant: new Date(
        localDateTimeToUtc(learningDate, input.settings.allowedWindowStart, input.timezone).getTime() - 1,
      ),
      settings: input.settings,
      candidates: selection.todayCandidates,
    });
    for (const batch of plan.batches) {
      events.push({ type: "exposure_batch_planned", learningDate, batchSequence: batch.sequence });
    }
    const failedSequences = new Set(input.failedBatchSequencesByDay?.[day] ?? []);
    const sentBatches = plan.batches.filter((batch) => !failedSequences.has(batch.sequence));
    const failedBatches = plan.batches.filter((batch) => failedSequences.has(batch.sequence));

    for (const batch of sentBatches) {
      if (sentIdempotencyKeys.has(batch.idempotencyKey)) {
        violations.push({
          type: "duplicate_send",
          learningDate,
          detail: `Duplicate idempotency key ${batch.idempotencyKey}.`,
        });
      }
      sentIdempotencyKeys.add(batch.idempotencyKey);
      events.push({ type: "exposure_batch_sent", learningDate, batchSequence: batch.sequence });
    }
    for (const batch of failedBatches) {
      events.push({ type: "exposure_batch_failed", learningDate, batchSequence: batch.sequence });
    }

    violations.push(...detectScheduleViolations(plan.batches, learningDate, input.settings));

    const sentItems = sentBatches.flatMap((batch) => batch.items);
    const reviewedItems = sentItems.slice(0, Math.floor(sentItems.length * (input.dailyReviewRate ?? 0.3)));

    reviewSignals = reviewedItems.map((item, index) => ({
      vocabularyItemId: item.id,
      result: simulatedReviewResult(index),
      answeredAt: localNoonUtc(learningDate),
    }));
    if (reviewSignals.length > 0) {
      events.push({ type: "review_started", learningDate });
    }
    for (const signal of reviewSignals) {
      events.push({
        type: "review_answered",
        learningDate,
        vocabularyItemId: signal.vocabularyItemId,
        result: signal.result,
      });
    }
    carryoverItems = [
      ...plan.carryoverCandidates.map((item) => ({ vocabularyItemId: item.id, reason: "unplanned_capacity" as const })),
      ...selection.activeCarryoverCandidates.map((item) => ({ vocabularyItemId: item.id, reason: "not_exposed" as const })),
    ];
    for (const item of carryoverItems) {
      events.push({ type: "carryover_created", learningDate, vocabularyItemId: item.vocabularyItemId });
    }
    vocabulary = markExposed(vocabulary, sentItems.map((item) => item.id), learningDate);

    days.push({
      day: day + 1,
      learningDate,
      plannedBatchCount: plan.batches.length,
      plannedWordCount: plan.plannedCount,
      sentBatchCount: sentBatches.length,
      sentWordCount: sentItems.length,
      failedBatchCount: failedBatches.length,
      reviewedCount: reviewedItems.length,
      knownCount: reviewSignals.filter((signal) => signal.result === "known").length,
      unsureCount: reviewSignals.filter((signal) => signal.result === "unsure").length,
      unknownCount: reviewSignals.filter((signal) => signal.result === "unknown").length,
      activeCarryoverCount: selection.activeCarryoverCount + plan.carryoverCandidateCount,
      backlogCount: selection.backlogCount,
      deliveryRate: plan.batches.length === 0 ? 0 : sentBatches.length / plan.batches.length,
      reviewStartRate: reviewedItems.length > 0 ? 1 : 0,
      paused: false,
    });
  }

  violations.push(...detectBacklogViolations(days, input.settings.dailyTargetCount));

  return {
    days,
    metrics: calculatePilotMetrics(days, input.settings.dailyTargetCount, violations),
    events,
    violations,
  };
}

export function calculatePilotMetrics(
  days: PilotDayResult[],
  dailyTargetCount: number,
  violations: ReadinessViolation[] = [],
): PilotMetrics {
  const activeDays = days.filter((day) => day.sentBatchCount > 0).length;
  const totalSentWords = days.reduce((sum, day) => sum + day.sentWordCount, 0);
  const totalTargetWords = days.length * dailyTargetCount;
  const totalReviewedDays = days.filter((day) => day.reviewedCount > 0).length;
  const totalReviewableWords = days.reduce((sum, day) => sum + day.sentWordCount, 0);
  const totalReviewedWords = days.reduce((sum, day) => sum + day.reviewedCount, 0);
  const allowedWindowViolations = violations.filter((violation) => violation.type === "allowed_window").length;
  const maxPingsViolations = violations.filter((violation) => violation.type === "max_pings_per_day").length;
  const duplicateSendViolations = violations.filter((violation) => violation.type === "duplicate_send").length;
  const carryoverStable = isCarryoverStable(days, dailyTargetCount);
  const reviewStartRate = days.length === 0 ? 0 : totalReviewedDays / days.length;

  const metrics = {
    dailyExposureDeliveryRate: average(days.map((day) => day.deliveryRate)),
    exposureCompletionProxy: totalTargetWords === 0 ? 0 : totalSentWords / totalTargetWords,
    reviewStartRate,
    reviewAnswerCompletionRate: totalReviewableWords === 0 ? 0 : totalReviewedWords / totalReviewableWords,
    carryoverStable,
    mvpReady: false,
    activeDays,
    allowedWindowViolations,
    maxPingsViolations,
    duplicateSendViolations,
  };
  metrics.mvpReady =
    metrics.dailyExposureDeliveryRate >= 0.95 &&
    metrics.activeDays >= 5 &&
    metrics.reviewStartRate >= 0.5 &&
    metrics.carryoverStable &&
    allowedWindowViolations === 0 &&
    maxPingsViolations === 0 &&
    duplicateSendViolations === 0;

  return metrics;
}

export function describePilotSimulation(result: PilotSimulationResult): string {
  const dayLines = result.days.map(
    (day) =>
      `Day ${day.day} ${day.learningDate}: planned=${day.plannedWordCount}, reviewed=${day.reviewedCount}, carryover=${day.activeCarryoverCount}, backlog=${day.backlogCount}`,
  );

  return [
    "7-day pilot simulation",
    "",
    ...dayLines,
    "",
    `Daily exposure delivery rate: ${formatRate(result.metrics.dailyExposureDeliveryRate)}`,
    `Exposure completion proxy: ${formatRate(result.metrics.exposureCompletionProxy)}`,
    `Review start rate: ${formatRate(result.metrics.reviewStartRate)}`,
    `Review answer completion rate: ${formatRate(result.metrics.reviewAnswerCompletionRate)}`,
    `Carryover stable: ${result.metrics.carryoverStable ? "yes" : "no"}`,
    `Active days: ${result.metrics.activeDays}`,
    `Allowed-window violations: ${result.metrics.allowedWindowViolations}`,
    `Max-pings violations: ${result.metrics.maxPingsViolations}`,
    `Duplicate-send violations: ${result.metrics.duplicateSendViolations}`,
    `MVP ready by simulation gate: ${result.metrics.mvpReady ? "yes" : "no"}`,
  ].join("\n");
}

function markExposed(vocabulary: CandidateVocabularyItem[], exposedIds: string[], learningDate: LocalDate): CandidateVocabularyItem[] {
  const exposed = new Set(exposedIds);
  const exposedAt = localNoonUtc(learningDate);
  return vocabulary.map((item) => (exposed.has(item.id) ? { ...item, lastExposedAt: exposedAt, exposureCount: (item.exposureCount ?? 0) + 1 } : item));
}

function isCarryoverStable(days: PilotDayResult[], dailyTargetCount: number): boolean {
  if (days.length < 3) {
    return true;
  }

  const activeDays = days.filter((day) => !day.paused);
  const initialBacklogCount = activeDays[0]?.backlogCount ?? 0;
  const finalBacklogCount = activeDays.at(-1)?.backlogCount ?? 0;
  const maxBacklogCount = Math.max(0, ...activeDays.map((day) => day.backlogCount));
  if (finalBacklogCount > initialBacklogCount + dailyTargetCount || maxBacklogCount > dailyTargetCount * 2) {
    return false;
  }

  for (let index = 2; index < activeDays.length; index += 1) {
    const a = activeDays[index - 2]?.backlogCount ?? 0;
    const b = activeDays[index - 1]?.backlogCount ?? 0;
    const c = activeDays[index]?.backlogCount ?? 0;
    if (a < b && b < c) {
      return false;
    }
  }
  return true;
}

function detectBacklogViolations(days: PilotDayResult[], dailyTargetCount: number): ReadinessViolation[] {
  const activeDays = days.filter((day) => !day.paused);
  const violations: ReadinessViolation[] = [];
  const initialBacklogCount = activeDays[0]?.backlogCount ?? 0;
  const finalDay = activeDays.at(-1);
  const maxBacklogDay = activeDays.reduce<PilotDayResult | undefined>(
    (currentMax, day) => (!currentMax || day.backlogCount > currentMax.backlogCount ? day : currentMax),
    undefined,
  );

  for (let index = 2; index < activeDays.length; index += 1) {
    const a = activeDays[index - 2];
    const b = activeDays[index - 1];
    const c = activeDays[index];
    if (a && b && c && a.backlogCount < b.backlogCount && b.backlogCount < c.backlogCount) {
      violations.push({
        type: "backlog_growth",
        learningDate: c.learningDate,
        detail: "Backlog increased for three consecutive active days.",
      });
    }
  }
  if (finalDay && finalDay.backlogCount > initialBacklogCount + dailyTargetCount) {
    violations.push({
      type: "backlog_limit",
      learningDate: finalDay.learningDate,
      detail: "Final backlog exceeded initial backlog plus daily target.",
    });
  }
  if (maxBacklogDay && maxBacklogDay.backlogCount > dailyTargetCount * 2) {
    violations.push({
      type: "backlog_limit",
      learningDate: maxBacklogDay.learningDate,
      detail: "Backlog exceeded twice the daily target.",
    });
  }

  return violations;
}

function detectScheduleViolations(
  batches: Array<{ scheduledLocalTime: string }>,
  learningDate: LocalDate,
  settings: UserSettingsRecord,
): ReadinessViolation[] {
  const violations: ReadinessViolation[] = [];
  if (batches.length > settings.maxPingsPerDay) {
    violations.push({
      type: "max_pings_per_day",
      learningDate,
      detail: `Planned ${batches.length} batches with max pings ${settings.maxPingsPerDay}.`,
    });
  }
  for (const batch of batches) {
    if (batch.scheduledLocalTime < settings.allowedWindowStart || batch.scheduledLocalTime > settings.allowedWindowEnd) {
      violations.push({
        type: "allowed_window",
        learningDate,
        detail: `Scheduled ${batch.scheduledLocalTime} outside ${settings.allowedWindowStart}-${settings.allowedWindowEnd}.`,
      });
    }
  }

  return violations;
}

function simulatedReviewResult(index: number): ReviewSignal["result"] {
  if (index % 5 === 0) return "unknown";
  if (index % 3 === 0) return "unsure";
  return "known";
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function addDays(date: LocalDate, days: number): LocalDate {
  const utc = Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)) + days);
  return new Date(utc).toISOString().slice(0, 10) as LocalDate;
}

function localNoonUtc(date: LocalDate): Date {
  return new Date(`${date}T03:00:00.000Z`);
}

function formatRate(value: number): string {
  return `${Math.round(value * 100)}%`;
}
