import type { TodaySummary, VocabularyItemRecord } from "../domain/types.js";
import type { LocalDate } from "../time/local-date.js";
import type { ReviewResult } from "../review/review-types.js";

export type CarryoverReason = "unplanned_capacity" | "not_exposed" | "weak_review";

export type CarryoverItem = {
  vocabularyItemId: string;
  reason: CarryoverReason;
};

export type CandidateVocabularyItem = Pick<
  VocabularyItemRecord,
  "id" | "term" | "meaning" | "status"
> & {
  lastExposedAt?: Date | null;
  createdAt?: Date | null;
  exposureCount?: number;
  mistakeCount?: number;
};

export type ReviewSignal = {
  vocabularyItemId: string;
  result: ReviewResult;
  answeredAt: Date;
};

export type PrioritySelectionInput = {
  dailyTargetCount: number;
  carryoverItems: CarryoverItem[];
  reviewSignals: ReviewSignal[];
  vocabulary: CandidateVocabularyItem[];
};

export type PrioritySelection = {
  todayCandidates: CandidateVocabularyItem[];
  activeCarryoverCandidates: CandidateVocabularyItem[];
  backlogCandidates: CandidateVocabularyItem[];
  /**
   * Alias for todayCandidates, kept as the direct input for the M2 planner.
   */
  candidates: CandidateVocabularyItem[];
  activeCarryoverCount: number;
  backlogCount: number;
  diagnostics: {
    carryoverLimit: number;
    carryoverInputCount: number;
    weakCount: number;
    newCount: number;
    longUnexposedCount: number;
  };
};

export type DailyStateInput = {
  learningDate: LocalDate;
  targetCount: number;
  exposedCount: number;
  reviewedCount: number;
  carryoverCount: number;
  backlogCount: number;
  userStatus: TodaySummary["userStatus"];
  activeVocabularyCount: number;
};
