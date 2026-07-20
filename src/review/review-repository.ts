import type { ReviewAnswerRecord, ReviewItem, ReviewSessionRecord, ReviewSessionStatus } from "./review-types.js";

export type CreateReviewSessionInput = {
  userId: string;
  sourceExposureBatchId?: string;
  items: ReviewItem[];
  now: Date;
  expiresAt: Date;
};

export type SaveReviewAnswerInput = {
  sessionId: string;
  sequence: number;
  result: ReviewAnswerRecord["result"];
  responseTimeMs: number | null;
  hintUsed: boolean;
  answeredAt: Date;
};

export type AdvanceAfterRevealInput = {
  sessionId: string;
  sequence: number;
  advancedAt: Date;
  nextQuestionShownAt: Date;
  transition: ReviewAnswerTransition;
};

export type ReviewAnswerTransition =
  | {
      type: "advance";
      nextSequence: number;
    }
  | {
      type: "complete";
    };

export type ReviewRepository = {
  createSession(input: CreateReviewSessionInput): Promise<ReviewSessionRecord>;
  getSession(sessionId: string): Promise<ReviewSessionRecord | null>;
  findSessionBySourceExposureBatch(sourceExposureBatchId: string): Promise<ReviewSessionRecord | null>;
  markHintUsed(sessionId: string, sequence: number, now: Date): Promise<boolean>;
  getFirstInteractionAt(sessionId: string, sequence: number): Promise<Date | null>;
  saveAnswer(input: SaveReviewAnswerInput): Promise<ReviewAnswerRecord | "duplicate" | "stale">;
  getAnswer(sessionId: string, sequence: number): Promise<ReviewAnswerRecord | null>;
  advanceAfterReveal(input: AdvanceAfterRevealInput): Promise<"advanced" | "duplicate" | "stale">;
  setSessionStatus(sessionId: string, status: Extract<ReviewSessionStatus, "abandoned" | "expired">, now: Date): Promise<boolean>;
  listAnswers(sessionId: string): Promise<ReviewAnswerRecord[]>;
  wasHintUsed(sessionId: string, sequence: number): Promise<boolean>;
};
