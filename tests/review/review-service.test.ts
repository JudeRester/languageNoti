import { describe, expect, it } from "vitest";
import { InMemoryReviewRepository } from "../../src/review/in-memory-review-repository.js";
import { formatReviewQuestion, formatReviewSummary } from "../../src/review/messages.js";
import type { ReviewRepository } from "../../src/review/review-repository.js";
import { ReviewService } from "../../src/review/review-service.js";
import type { ReviewSessionStatus } from "../../src/review/review-types.js";

describe("ReviewService", () => {
  it("starts a lightweight session with at most five default items", async () => {
    const service = createService(new Date("2026-06-12T00:00:00.000Z"));
    const result = await service.startSession({ userId: "user_1", candidates: makeItems(8) });

    expect(result.status).toBe("question");
    if (result.status === "question") {
      expect(result.question.sequence).toBe(1);
      expect(result.question.totalCount).toBe(5);
      expect(formatReviewQuestion(result.question).text).toContain("Quick check 1 / 5");
    }
  });

  it("reuses an active exposure-sourced session", async () => {
    const now = new MutableNow(new Date("2026-06-12T00:00:00.000Z"));
    const repository = new InMemoryReviewRepository();
    const service = new ReviewService({ repository, now: () => now.value });
    const first = await service.startSession({
      userId: "user_1",
      sourceExposureBatchId: "batch_1",
      candidates: makeItems(3),
      requestedCount: 3,
    });
    const second = await service.startSession({
      userId: "user_1",
      sourceExposureBatchId: "batch_1",
      candidates: makeItems(3),
      requestedCount: 3,
    });

    expect(first.status).toBe("question");
    expect(second.status).toBe("question");
    if (first.status === "question" && second.status === "question") {
      expect(second.question.sessionId).toBe(first.question.sessionId);
      expect(second.question.totalCount).toBe(3);
    }
    expect(await repository.findSessionBySourceExposureBatch("batch_1")).toMatchObject({
      sourceExposureBatchId: "batch_1",
    });
  });

  it("does not create a new session for a completed exposure-sourced session", async () => {
    const now = new MutableNow(new Date("2026-06-12T00:00:00.000Z"));
    const repository = new InMemoryReviewRepository();
    const service = new ReviewService({ repository, now: () => now.value });
    const first = await service.startSession({
      userId: "user_1",
      sourceExposureBatchId: "batch_1",
      candidates: makeItems(1),
      requestedCount: 1,
    });
    if (first.status !== "question") throw new Error("Expected question");
    await service.answer({
      sessionId: first.question.sessionId,
      sequence: 1,
      result: "known",
      questionSentAt: first.question.sentAt,
    });

    const second = await service.startSession({
      userId: "user_1",
      sourceExposureBatchId: "batch_1",
      candidates: makeItems(1),
      requestedCount: 1,
    });

    expect(second).toEqual({
      status: "stale",
      message: "This exposure review was already started.\nKeep going from the active review message or the next notification.",
    });
  });

  it("shows a hint and records an answer once", async () => {
    const now = new MutableNow(new Date("2026-06-12T00:00:00.000Z"));
    const repository = new InMemoryReviewRepository();
    const service = new ReviewService({ repository, now: () => now.value });
    const started = await service.startSession({ userId: "user_1", candidates: makeItems(1) });
    if (started.status !== "question") throw new Error("Expected question");

    now.value = new Date("2026-06-12T00:00:05.000Z");
    const hinted = await service.showHint({ sessionId: started.question.sessionId, sequence: 1 });
    expect(hinted.status).toBe("question");
    if (hinted.status === "question") {
      expect(hinted.question.hintVisible).toBe(true);
      expect(formatReviewQuestion(hinted.question).text).toContain("meaning1");
    }

    now.value = new Date("2026-06-12T00:00:08.000Z");
    const answered = await service.answer({
      sessionId: started.question.sessionId,
      sequence: 1,
      result: "unsure",
      questionSentAt: started.question.sentAt,
    });

    expect(answered.status).toBe("completed");
    if (answered.status === "completed") {
      expect(answered.summary).toMatchObject({ answeredCount: 1, unsureCount: 1, weakCount: 1 });
      expect(formatReviewSummary(answered.summary)).toContain("Unsure: 1");
    }
    expect(await repository.listAnswers(started.question.sessionId)).toMatchObject([{ responseTimeMs: 5000, hintUsed: true }]);

    const duplicate = await service.answer({
      sessionId: started.question.sessionId,
      sequence: 1,
      result: "known",
      questionSentAt: started.question.sentAt,
    });
    expect(duplicate).toEqual({ status: "stale", message: "This review is no longer active.\nKeep going from the next notification." });
  });

  it("sets response time to null after ten minutes", async () => {
    const now = new MutableNow(new Date("2026-06-12T00:00:00.000Z"));
    const repository = new InMemoryReviewRepository();
    const service = new ReviewService({ repository, now: () => now.value });
    const started = await service.startSession({ userId: "user_1", candidates: makeItems(1) });
    if (started.status !== "question") throw new Error("Expected question");

    now.value = new Date("2026-06-12T00:11:00.000Z");
    await service.answer({
      sessionId: started.question.sessionId,
      sequence: 1,
      result: "known",
      questionSentAt: started.question.sentAt,
    });

    expect(await repository.listAnswers(started.question.sessionId)).toMatchObject([{ responseTimeMs: null }]);
  });

  it("treats expired sessions as stale", async () => {
    const now = new MutableNow(new Date("2026-06-12T00:00:00.000Z"));
    const service = createService(now.value, now);
    const started = await service.startSession({ userId: "user_1", candidates: makeItems(1) });
    if (started.status !== "question") throw new Error("Expected question");

    now.value = new Date("2026-06-12T00:31:00.000Z");
    expect(await service.showHint({ sessionId: started.question.sessionId, sequence: 1 })).toEqual({
      status: "stale",
      message: "This review is no longer active.\nKeep going from the next notification.",
    });
  });

  it("rejects stale sequence callbacks", async () => {
    const now = new MutableNow(new Date("2026-06-12T00:00:00.000Z"));
    const service = createService(now.value, now);
    const started = await service.startSession({ userId: "user_1", candidates: makeItems(2) });
    if (started.status !== "question") throw new Error("Expected question");

    await service.answer({
      sessionId: started.question.sessionId,
      sequence: 1,
      result: "known",
      questionSentAt: started.question.sentAt,
    });

    const stale = await service.answer({
      sessionId: started.question.sessionId,
      sequence: 1,
      result: "known",
      questionSentAt: started.question.sentAt,
    });
    expect(stale.status).toBe("stale");
  });

  it("does not show the next question when current sequence recording fails", async () => {
    const now = new MutableNow(new Date("2026-06-12T00:00:00.000Z"));
    const baseRepository = new InMemoryReviewRepository();
    const repository = new TransitionFailingReviewRepository(baseRepository, { failSetCurrentSequence: true });
    const service = new ReviewService({ repository, now: () => now.value });
    const started = await service.startSession({ userId: "user_1", candidates: makeItems(2), requestedCount: 2 });
    if (started.status !== "question") throw new Error("Expected question");

    const answered = await service.answer({
      sessionId: started.question.sessionId,
      sequence: 1,
      result: "known",
      questionSentAt: started.question.sentAt,
    });

    expect(answered).toEqual({
      status: "stale",
      message: "This review is no longer active.\nKeep going from the next notification.",
    });
    expect(await baseRepository.listAnswers(started.question.sessionId)).toHaveLength(1);
  });

  it("does not report completion when completion recording fails", async () => {
    const now = new MutableNow(new Date("2026-06-12T00:00:00.000Z"));
    const baseRepository = new InMemoryReviewRepository();
    const repository = new TransitionFailingReviewRepository(baseRepository, { failCompleteSession: true });
    const service = new ReviewService({ repository, now: () => now.value });
    const started = await service.startSession({ userId: "user_1", candidates: makeItems(1), requestedCount: 1 });
    if (started.status !== "question") throw new Error("Expected question");

    const answered = await service.answer({
      sessionId: started.question.sessionId,
      sequence: 1,
      result: "known",
      questionSentAt: started.question.sentAt,
    });

    expect(answered).toEqual({
      status: "stale",
      message: "This review is no longer active.\nKeep going from the next notification.",
    });
    expect(await baseRepository.listAnswers(started.question.sessionId)).toHaveLength(1);
  });

  it("does not report abandoned completion when abandon recording fails", async () => {
    const now = new MutableNow(new Date("2026-06-12T00:00:00.000Z"));
    const repository = new TransitionFailingReviewRepository(new InMemoryReviewRepository(), { failSetSessionStatus: true });
    const service = new ReviewService({ repository, now: () => now.value });
    const started = await service.startSession({ userId: "user_1", candidates: makeItems(1), requestedCount: 1 });
    if (started.status !== "question") throw new Error("Expected question");

    const abandoned = await service.abandon({ sessionId: started.question.sessionId });

    expect(abandoned).toEqual({
      status: "stale",
      message: "This review is no longer active.\nKeep going from the next notification.",
    });
  });
});

class MutableNow {
  constructor(public value: Date) {}
}

function createService(date: Date, mutable?: MutableNow) {
  const now = mutable ?? new MutableNow(date);
  return new ReviewService({ repository: new InMemoryReviewRepository(), now: () => now.value });
}

function makeItems(count: number) {
  return Array.from({ length: count }, (_, index) => {
    const sequence = index + 1;
    return {
      id: `vocab_${sequence}`,
      term: `word${sequence}`,
      meaning: `meaning${sequence}`,
    };
  });
}

class TransitionFailingReviewRepository implements ReviewRepository {
  constructor(
    private readonly inner: ReviewRepository,
    private readonly failures: {
      failSetCurrentSequence?: boolean;
      failCompleteSession?: boolean;
      failSetSessionStatus?: boolean;
    },
  ) {}

  createSession(input: Parameters<ReviewRepository["createSession"]>[0]) {
    return this.inner.createSession(input);
  }

  getSession(sessionId: string) {
    return this.inner.getSession(sessionId);
  }

  findSessionBySourceExposureBatch(sourceExposureBatchId: string) {
    return this.inner.findSessionBySourceExposureBatch(sourceExposureBatchId);
  }

  async setCurrentSequence(sessionId: string, sequence: number, now: Date) {
    if (this.failures.failSetCurrentSequence) {
      return false;
    }
    return this.inner.setCurrentSequence(sessionId, sequence, now);
  }

  markHintUsed(sessionId: string, sequence: number, now: Date) {
    return this.inner.markHintUsed(sessionId, sequence, now);
  }

  getFirstInteractionAt(sessionId: string, sequence: number) {
    return this.inner.getFirstInteractionAt(sessionId, sequence);
  }

  saveAnswer(input: Parameters<ReviewRepository["saveAnswer"]>[0]) {
    return this.inner.saveAnswer(input);
  }

  async completeSession(sessionId: string, now: Date) {
    if (this.failures.failCompleteSession) {
      return false;
    }
    return this.inner.completeSession(sessionId, now);
  }

  async setSessionStatus(sessionId: string, status: Extract<ReviewSessionStatus, "abandoned" | "expired">, now: Date) {
    if (this.failures.failSetSessionStatus) {
      return false;
    }
    return this.inner.setSessionStatus(sessionId, status, now);
  }

  listAnswers(sessionId: string) {
    return this.inner.listAnswers(sessionId);
  }

  wasHintUsed(sessionId: string, sequence: number) {
    return this.inner.wasHintUsed(sessionId, sequence);
  }
}
