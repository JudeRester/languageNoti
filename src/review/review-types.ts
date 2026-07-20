import type { VocabularyItemRecord } from "../domain/types.js";

export type ReviewSessionStatus = "active" | "completed" | "abandoned" | "expired";
export type ReviewResult = "known" | "unsure" | "unknown";
export type ReviewResponsePhase = "queued" | "recall_pending" | "meaning_revealed" | "advanced";

export type ReviewItem = Pick<VocabularyItemRecord, "id" | "term" | "meaning">;

export type ReviewSessionItemRecord = ReviewItem & {
  sessionId: string;
  sequence: number;
  responsePhase: ReviewResponsePhase;
  promptVersion: string;
  questionShownAt: Date | null;
  meaningRevealedAt: Date | null;
  advancedAt: Date | null;
  hintUsed: boolean;
};

export type ReviewSessionRecord = {
  id: string;
  userId: string;
  sourceExposureBatchId: string | null;
  status: ReviewSessionStatus;
  items: ReviewSessionItemRecord[];
  currentSequence: number;
  startedAt: Date;
  expiresAt: Date;
  lastInteractionAt: Date;
};

export type ReviewAnswerRecord = {
  sessionId: string;
  vocabularyItemId: string;
  sequence: number;
  result: ReviewResult;
  responseTimeMs: number | null;
  hintUsed: boolean;
  answeredAt: Date;
};

export type ReviewQuestionView = {
  sessionId: string;
  sequence: number;
  totalCount: number;
  item: ReviewItem;
  hintUsed: boolean;
  promptVersion: string;
  questionShownAt: Date;
};

export type ReviewRevealView = {
  sessionId: string;
  sequence: number;
  totalCount: number;
  item: ReviewItem;
  answer: ReviewAnswerRecord;
  promptVersion: string;
  meaningRevealedAt: Date;
};

export type ReviewActionResult =
  | {
      status: "question";
      question: ReviewQuestionView;
    }
  | {
      status: "reveal";
      reveal: ReviewRevealView;
    }
  | {
      status: "completed";
      summary: ReviewSummary;
    }
  | {
      status: "stale";
      message: string;
    };

export type ReviewSummary = {
  answeredCount: number;
  knownCount: number;
  unsureCount: number;
  unknownCount: number;
  weakCount: number;
};
