import type { TodaySummary } from "../domain/types.js";
import type {
  CandidateVocabularyItem,
  CarryoverItem,
  DailyStateInput,
  PrioritySelection,
  PrioritySelectionInput,
  ReviewSignal,
} from "./types.js";

export function selectNextExposureCandidates(input: PrioritySelectionInput): PrioritySelection {
  const activeVocabulary = input.vocabulary.filter((item) => item.status === "active");
  const vocabularyById = new Map(activeVocabulary.map((item) => [item.id, item]));
  const carryoverLimit = input.dailyTargetCount * 2;

  const ranked = new Map<string, CandidateVocabularyItem>();

  addCarryover(ranked, input.carryoverItems, vocabularyById);
  const weakItems = weakReviewItems(input.reviewSignals, vocabularyById);
  addItems(ranked, weakItems);

  const newItems = activeVocabulary.filter((item) => !item.lastExposedAt);
  addItems(ranked, sortByCreatedAt(newItems));

  const longUnexposedItems = activeVocabulary
    .filter((item) => item.lastExposedAt)
    .sort((a, b) => (a.lastExposedAt?.getTime() ?? 0) - (b.lastExposedAt?.getTime() ?? 0));
  addItems(ranked, longUnexposedItems);

  const rankedItems = [...ranked.values()];
  const todayCandidates = rankedItems.slice(0, input.dailyTargetCount);
  const activeCarryoverCandidates = rankedItems.slice(input.dailyTargetCount, carryoverLimit);
  const backlogCandidates = rankedItems.slice(carryoverLimit);

  return {
    todayCandidates,
    activeCarryoverCandidates,
    backlogCandidates,
    candidates: todayCandidates,
    activeCarryoverCount: activeCarryoverCandidates.length,
    backlogCount: backlogCandidates.length,
    diagnostics: {
      carryoverLimit,
      carryoverInputCount: input.carryoverItems.length,
      weakCount: weakItems.length,
      newCount: newItems.length,
      longUnexposedCount: longUnexposedItems.length,
    },
  };
}

export function buildTodaySummary(input: DailyStateInput): TodaySummary {
  return {
    learningDate: input.learningDate,
    targetCount: input.targetCount,
    activeVocabularyCount: input.activeVocabularyCount,
    exposedCount: input.exposedCount,
    reviewedCount: input.reviewedCount,
    carryoverCount: input.carryoverCount,
    backlogCount: input.backlogCount,
    userStatus: input.userStatus,
  };
}

function addCarryover(
  selected: Map<string, CandidateVocabularyItem>,
  carryoverItems: CarryoverItem[],
  vocabularyById: Map<string, CandidateVocabularyItem>,
): void {
  for (const carryover of carryoverItems) {
    const item = vocabularyById.get(carryover.vocabularyItemId);
    if (item) {
      selected.set(item.id, item);
    }
  }
}

function weakReviewItems(signals: ReviewSignal[], vocabularyById: Map<string, CandidateVocabularyItem>): CandidateVocabularyItem[] {
  return signals
    .filter((signal) => signal.result === "unsure" || signal.result === "unknown")
    .sort((a, b) => reviewResultRank(a.result) - reviewResultRank(b.result) || b.answeredAt.getTime() - a.answeredAt.getTime())
    .map((signal) => vocabularyById.get(signal.vocabularyItemId))
    .filter((item): item is CandidateVocabularyItem => Boolean(item));
}

function addItems(selected: Map<string, CandidateVocabularyItem>, items: CandidateVocabularyItem[]): void {
  for (const item of items) {
    if (!selected.has(item.id)) {
      selected.set(item.id, item);
    }
  }
}

function sortByCreatedAt(items: CandidateVocabularyItem[]): CandidateVocabularyItem[] {
  return [...items].sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0));
}

function reviewResultRank(result: ReviewSignal["result"]): number {
  if (result === "unknown") return 0;
  if (result === "unsure") return 1;
  return 2;
}
