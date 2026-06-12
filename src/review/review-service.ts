import type { ReviewRepository } from "./review-repository.js";
import type { ReviewActionResult, ReviewItem, ReviewQuestionView, ReviewResult, ReviewSummary } from "./review-types.js";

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

  async startSession(input: { userId: string; candidates: ReviewItem[]; requestedCount?: number; sourceExposureBatchId?: string }): Promise<ReviewActionResult> {
    const items = input.candidates.slice(0, clamp(input.requestedCount ?? defaultReviewCount, 1, maxReviewCount));
    if (items.length === 0) {
      return { status: "stale", message: "There are no words to review right now. Add a few words first." };
    }

    const now = this.dependencies.now();
    if (input.sourceExposureBatchId) {
      const existing = await this.dependencies.repository.findSessionBySourceExposureBatch(input.sourceExposureBatchId);
      if (existing && existing.status === "active" && existing.expiresAt.getTime() > now.getTime()) {
        return { status: "question", question: questionView(existing.id, existing.currentSequence, existing.items, false, now) };
      }
      if (existing && existing.status === "active") {
        await this.dependencies.repository.setSessionStatus(existing.id, "expired", now);
      }
      if (existing) {
        return { status: "stale", message: "This exposure review was already started.\nKeep going from the active review message or the next notification." };
      }
    }

    const session = await this.dependencies.repository.createSession({
      userId: input.userId,
      ...(input.sourceExposureBatchId ? { sourceExposureBatchId: input.sourceExposureBatchId } : {}),
      items,
      now,
      expiresAt: addMinutes(now, sessionTtlMinutes),
    });

    return { status: "question", question: questionView(session.id, 1, items, false, now) };
  }

  async showHint(input: { sessionId: string; sequence: number }): Promise<ReviewActionResult> {
    const now = this.dependencies.now();
    const session = await this.dependencies.repository.getSession(input.sessionId);
    if (!session || session.status !== "active") {
      return { status: "stale", message: staleReviewMessage() };
    }
    if (session.expiresAt.getTime() <= now.getTime()) {
      await this.dependencies.repository.setSessionStatus(input.sessionId, "expired", now);
      return { status: "stale", message: staleReviewMessage() };
    }

    const item = session.items[input.sequence - 1];
    if (!item) {
      return { status: "stale", message: staleReviewMessage() };
    }

    const marked = await this.dependencies.repository.markHintUsed(input.sessionId, input.sequence, now);
    if (!marked) {
      return { status: "stale", message: staleReviewMessage() };
    }
    return { status: "question", question: questionView(session.id, input.sequence, session.items, true, now) };
  }

  async answer(input: { sessionId: string; sequence: number; result: ReviewResult; questionSentAt: Date }): Promise<ReviewActionResult> {
    const now = this.dependencies.now();
    const session = await this.dependencies.repository.getSession(input.sessionId);
    if (!session || session.status !== "active") {
      return { status: "stale", message: staleReviewMessage() };
    }
    if (session.expiresAt.getTime() <= now.getTime()) {
      await this.dependencies.repository.setSessionStatus(input.sessionId, "expired", now);
      return { status: "stale", message: staleReviewMessage() };
    }

    const firstInteractionAt = (await this.dependencies.repository.getFirstInteractionAt(input.sessionId, input.sequence)) ?? now;
    const responseTimeMs =
      firstInteractionAt.getTime() - input.questionSentAt.getTime() > responseTimeoutMinutes * 60 * 1000
        ? null
        : Math.max(0, firstInteractionAt.getTime() - input.questionSentAt.getTime());
    const hintUsed = await this.dependencies.repository.wasHintUsed(input.sessionId, input.sequence);
    const answer = await this.dependencies.repository.saveAnswer({
      sessionId: input.sessionId,
      sequence: input.sequence,
      result: input.result,
      responseTimeMs,
      hintUsed,
      answeredAt: now,
    });

    if (answer === "duplicate") {
      return { status: "stale", message: "This answer was already recorded." };
    }
    if (answer === "stale") {
      return { status: "stale", message: staleReviewMessage() };
    }

    const nextSequence = input.sequence + 1;
    if (nextSequence > session.items.length) {
      const completed = await this.dependencies.repository.completeSession(input.sessionId, now);
      if (!completed) {
        return { status: "stale", message: staleReviewMessage() };
      }
      return { status: "completed", summary: await this.summary(input.sessionId) };
    }

    const advanced = await this.dependencies.repository.setCurrentSequence(input.sessionId, nextSequence, now);
    if (!advanced) {
      return { status: "stale", message: staleReviewMessage() };
    }
    return { status: "question", question: questionView(session.id, nextSequence, session.items, false, now) };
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

function questionView(sessionId: string, sequence: number, items: ReviewItem[], hintVisible: boolean, sentAt: Date): ReviewQuestionView {
  const item = items[sequence - 1];
  if (!item) {
    throw new Error(`Missing review item for sequence ${sequence}.`);
  }

  return {
    sessionId,
    sequence,
    totalCount: items.length,
    item,
    hintVisible,
    sentAt,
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
