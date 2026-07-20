import type { ReviewRepository } from "./review-repository.js";
import type {
  ReviewActionResult,
  ReviewAnswerRecord,
  ReviewItem,
  ReviewQuestionView,
  ReviewResult,
  ReviewSessionItemRecord,
  ReviewSessionRecord,
  ReviewSummary,
} from "./review-types.js";

const defaultReviewCount = 5;
const maxReviewCount = 10;
const sessionTtlMinutes = 30;
const responseTimeoutMinutes = 10;

export type ReviewServiceDependencies = {
  repository: ReviewRepository;
  now: () => Date;
};

export class ReviewService {
  constructor(private readonly dependencies: ReviewServiceDependencies) {}

  async startSession(input: {
    userId: string;
    candidates: ReviewItem[];
    requestedCount?: number;
    sourceExposureBatchId?: string;
  }): Promise<ReviewActionResult> {
    const items = input.candidates.slice(0, clamp(input.requestedCount ?? defaultReviewCount, 1, maxReviewCount));
    if (items.length === 0) {
      return { status: "stale", message: "There are no words to review right now. Add a few words first." };
    }

    const now = this.dependencies.now();
    if (input.sourceExposureBatchId) {
      const existing = await this.dependencies.repository.findSessionBySourceExposureBatch(input.sourceExposureBatchId);
      if (existing && existing.status === "active" && existing.expiresAt.getTime() > now.getTime()) {
        return this.currentView(existing);
      }
      if (existing && existing.status === "active") {
        await this.dependencies.repository.setSessionStatus(existing.id, "expired", now);
      }
      if (existing) {
        return {
          status: "stale",
          message: "This exposure review was already started.\nKeep going from the active review message or the next notification.",
        };
      }
    }

    const session = await this.dependencies.repository.createSession({
      userId: input.userId,
      ...(input.sourceExposureBatchId ? { sourceExposureBatchId: input.sourceExposureBatchId } : {}),
      items,
      now,
      expiresAt: addMinutes(now, sessionTtlMinutes),
    });

    return this.currentView(session);
  }

  async showHint(input: { sessionId: string; sequence: number }): Promise<ReviewActionResult> {
    const now = this.dependencies.now();
    const session = await this.activeSession(input.sessionId, now);
    if (!session || session.currentSequence !== input.sequence) {
      return { status: "stale", message: staleReviewMessage() };
    }
    const item = session.items[input.sequence - 1];
    if (!item || item.responsePhase !== "recall_pending") {
      return this.currentView(session);
    }

    const marked = await this.dependencies.repository.markHintUsed(input.sessionId, input.sequence, now);
    if (!marked) {
      return { status: "stale", message: staleReviewMessage() };
    }
    return {
      status: "question",
      question: questionView({ ...item, hintUsed: true }, session.items.length),
    };
  }

  async answer(input: { sessionId: string; sequence: number; result: ReviewResult }): Promise<ReviewActionResult> {
    const now = this.dependencies.now();
    const session = await this.activeSession(input.sessionId, now);
    if (!session) {
      return { status: "stale", message: staleReviewMessage() };
    }
    if (session.currentSequence !== input.sequence) {
      return this.currentView(session);
    }

    const item = session.items[input.sequence - 1];
    if (!item) {
      return { status: "stale", message: staleReviewMessage() };
    }
    if (item.responsePhase === "meaning_revealed") {
      return this.revealFromStoredAnswer(session, item);
    }
    if (item.responsePhase !== "recall_pending" || !item.questionShownAt) {
      return { status: "stale", message: staleReviewMessage() };
    }

    const elapsedMs = now.getTime() - item.questionShownAt.getTime();
    const responseTimeMs = elapsedMs > responseTimeoutMinutes * 60 * 1000 ? null : Math.max(0, elapsedMs);
    const hintUsed = await this.dependencies.repository.wasHintUsed(input.sessionId, input.sequence);
    const saved = await this.dependencies.repository.saveAnswer({
      sessionId: input.sessionId,
      sequence: input.sequence,
      result: input.result,
      responseTimeMs,
      hintUsed,
      answeredAt: now,
    });

    if (saved === "stale") {
      return { status: "stale", message: staleReviewMessage() };
    }
    if (saved === "duplicate") {
      const refreshed = await this.dependencies.repository.getSession(input.sessionId);
      if (!refreshed) {
        return { status: "stale", message: staleReviewMessage() };
      }
      return this.currentView(refreshed);
    }

    return {
      status: "reveal",
      reveal: revealView(item, session.items.length, saved, now),
    };
  }

  async next(input: { sessionId: string; sequence: number }): Promise<ReviewActionResult> {
    const now = this.dependencies.now();
    const session = await this.dependencies.repository.getSession(input.sessionId);
    if (!session) {
      return { status: "stale", message: staleReviewMessage() };
    }
    if (session.status === "completed") {
      return { status: "completed", summary: await this.summary(input.sessionId) };
    }
    if (session.status !== "active") {
      return { status: "stale", message: staleReviewMessage() };
    }
    if (session.expiresAt.getTime() <= now.getTime()) {
      await this.dependencies.repository.setSessionStatus(input.sessionId, "expired", now);
      return { status: "stale", message: staleReviewMessage() };
    }
    if (session.currentSequence !== input.sequence) {
      return session.currentSequence > input.sequence
        ? this.currentView(session)
        : { status: "stale", message: staleReviewMessage() };
    }

    const item = session.items[input.sequence - 1];
    const answer = await this.dependencies.repository.getAnswer(input.sessionId, input.sequence);
    if (!item || item.responsePhase !== "meaning_revealed" || !answer) {
      return { status: "stale", message: staleReviewMessage() };
    }

    const nextSequence = input.sequence + 1;
    const transition =
      nextSequence > session.items.length
        ? ({ type: "complete" } as const)
        : ({ type: "advance", nextSequence } as const);
    const advanced = await this.dependencies.repository.advanceAfterReveal({
      sessionId: input.sessionId,
      sequence: input.sequence,
      advancedAt: now,
      nextQuestionShownAt: now,
      transition,
    });

    if (advanced === "stale") {
      return { status: "stale", message: staleReviewMessage() };
    }
    if (transition.type === "complete") {
      return { status: "completed", summary: await this.summary(input.sessionId) };
    }

    const refreshed = await this.dependencies.repository.getSession(input.sessionId);
    if (!refreshed) {
      return { status: "stale", message: staleReviewMessage() };
    }
    return this.currentView(refreshed);
  }

  async abandon(input: { sessionId: string }): Promise<ReviewActionResult> {
    const now = this.dependencies.now();
    const session = await this.dependencies.repository.getSession(input.sessionId);
    if (!session || session.status !== "active") {
      return { status: "stale", message: staleReviewMessage() };
    }

    const abandoned = await this.dependencies.repository.setSessionStatus(input.sessionId, "abandoned", now);
    if (!abandoned) {
      return { status: "stale", message: staleReviewMessage() };
    }
    return { status: "completed", summary: await this.summary(input.sessionId) };
  }

  private async activeSession(sessionId: string, now: Date): Promise<ReviewSessionRecord | null> {
    const session = await this.dependencies.repository.getSession(sessionId);
    if (!session || session.status !== "active") {
      return null;
    }
    if (session.expiresAt.getTime() <= now.getTime()) {
      await this.dependencies.repository.setSessionStatus(sessionId, "expired", now);
      return null;
    }
    return session;
  }

  private async currentView(session: ReviewSessionRecord): Promise<ReviewActionResult> {
    if (session.status === "completed") {
      return { status: "completed", summary: await this.summary(session.id) };
    }
    if (session.status !== "active") {
      return { status: "stale", message: staleReviewMessage() };
    }
    const item = session.items[session.currentSequence - 1];
    if (!item) {
      return { status: "stale", message: staleReviewMessage() };
    }
    if (item.responsePhase === "meaning_revealed") {
      return this.revealFromStoredAnswer(session, item);
    }
    if (item.responsePhase === "recall_pending" && item.questionShownAt) {
      return { status: "question", question: questionView(item, session.items.length) };
    }
    return { status: "stale", message: staleReviewMessage() };
  }

  private async revealFromStoredAnswer(
    session: ReviewSessionRecord,
    item: ReviewSessionItemRecord,
  ): Promise<ReviewActionResult> {
    const answer = await this.dependencies.repository.getAnswer(session.id, item.sequence);
    if (!answer || !item.meaningRevealedAt) {
      return { status: "stale", message: staleReviewMessage() };
    }
    return {
      status: "reveal",
      reveal: revealView(item, session.items.length, answer, item.meaningRevealedAt),
    };
  }

  private async summary(sessionId: string): Promise<ReviewSummary> {
    const answers = await this.dependencies.repository.listAnswers(sessionId);
    const knownCount = answers.filter((answer) => answer.result === "known").length;
    const unsureCount = answers.filter((answer) => answer.result === "unsure").length;
    const unknownCount = answers.filter((answer) => answer.result === "unknown").length;

    return {
      answeredCount: answers.length,
      knownCount,
      unsureCount,
      unknownCount,
      weakCount: unsureCount + unknownCount,
    };
  }
}

function questionView(item: ReviewSessionItemRecord, totalCount: number): ReviewQuestionView {
  if (!item.questionShownAt) {
    throw new Error(`Review item ${item.sequence} has not been shown.`);
  }
  return {
    sessionId: item.sessionId,
    sequence: item.sequence,
    totalCount,
    item,
    hintUsed: item.hintUsed,
    promptVersion: item.promptVersion,
    questionShownAt: item.questionShownAt,
  };
}

function revealView(
  item: ReviewSessionItemRecord,
  totalCount: number,
  answer: ReviewAnswerRecord,
  meaningRevealedAt: Date,
) {
  return {
    sessionId: item.sessionId,
    sequence: item.sequence,
    totalCount,
    item,
    answer,
    promptVersion: item.promptVersion,
    meaningRevealedAt,
  };
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function staleReviewMessage(): string {
  return "This review is no longer active.\nKeep going from the next notification.";
}
