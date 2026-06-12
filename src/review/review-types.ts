import type { VocabularyItemRecord } from "../domain/types.js";

export type ReviewSessionStatus = "active" | "completed" | "abandoned" | "expired";
export type ReviewResult = "known" | "unsure" | "unknown";

export type ReviewItem = Pick<VocabularyItemRecord, "id" | "term" | "meaning">;

export type ReviewSessionRecord = {
  id: string;
  userId: string;
  sourceExposureBatchId: string | null;
  status: ReviewSessionStatus;
  items: ReviewItem[];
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
  hintVisible: boolean;
  sentAt: Date;
};

export type ReviewActionResult =
  | {
      status: "question";
      question: ReviewQuestionView;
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
