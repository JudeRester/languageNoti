import { describe, expect, it } from "vitest";
import { InMemoryReviewRepository } from "../../src/review/in-memory-review-repository.js";
import { formatReviewQuestion, formatReviewReveal } from "../../src/review/messages.js";
import { ReviewService } from "../../src/review/review-service.js";

describe("ReviewService recall-before-meaning flow", () => {
  it("stores the first question shown_at and hides meaning before recall", async () => {
    const { service } = setup();
    const result = await service.startSession({ userId: "user_1", candidates: makeItems(8) });

    expect(result.status).toBe("question");
    if (result.status !== "question") return;
    expect(result.question).toMatchObject({
      sequence: 1,
      totalCount: 5,
      hintUsed: false,
      promptVersion: "review-recall-v2",
      questionShownAt: new Date("2026-06-12T00:00:00.000Z"),
    });
    const message = formatReviewQuestion(result.question);
    expect(message.text).toContain("word1");
    expect(message.text).not.toContain("meaning1");
    expect(message.replyMarkup.inline_keyboard[0]).toHaveLength(3);
  });

  it("saves recall, keeps the sequence, and reveals meaning until Next", async () => {
    const { service, repository, now } = setup();
    const started = await start(service, 2);
    now.value = new Date("2026-06-12T00:00:05.000Z");

    const result = await service.answer({
      sessionId: started.question.sessionId,
      sequence: 1,
      result: "known",
    });

    expect(result.status).toBe("reveal");
    if (result.status !== "reveal") return;
    expect(formatReviewReveal(result.reveal).text).toContain("meaning1");
    expect(result.reveal.answer).toMatchObject({ result: "known", responseTimeMs: 5000, hintUsed: false });
    const session = await repository.getSession(started.question.sessionId);
    expect(session).toMatchObject({ currentSequence: 1, status: "active" });
    expect(session?.items[0]).toMatchObject({
      responsePhase: "meaning_revealed",
      meaningRevealedAt: now.value,
    });
  });

  it("idempotently re-renders the stored reveal for duplicate recall callbacks", async () => {
    const { service, repository } = setup();
    const started = await start(service, 1);
    const first = await service.answer({ sessionId: started.question.sessionId, sequence: 1, result: "unsure" });
    const duplicate = await service.answer({ sessionId: started.question.sessionId, sequence: 1, result: "known" });

    expect(first.status).toBe("reveal");
    expect(duplicate.status).toBe("reveal");
    if (duplicate.status === "reveal") {
      expect(duplicate.reveal.answer.result).toBe("unsure");
    }
    expect(await repository.listAnswers(started.question.sessionId)).toHaveLength(1);
  });

  it("advances only on Next and stores the next question shown_at once", async () => {
    const { service, repository, now } = setup();
    const started = await start(service, 2);
    await service.answer({ sessionId: started.question.sessionId, sequence: 1, result: "known" });
    now.value = new Date("2026-06-12T00:00:09.000Z");

    const next = await service.next({ sessionId: started.question.sessionId, sequence: 1 });
    const duplicateNext = await service.next({ sessionId: started.question.sessionId, sequence: 1 });

    expect(next.status).toBe("question");
    expect(duplicateNext.status).toBe("question");
    if (next.status === "question" && duplicateNext.status === "question") {
      expect(next.question.sequence).toBe(2);
      expect(next.question.questionShownAt).toEqual(now.value);
      expect(duplicateNext.question.questionShownAt).toEqual(now.value);
    }
    expect(await repository.getSession(started.question.sessionId)).toMatchObject({
      currentSequence: 2,
      items: [
        { responsePhase: "advanced", advancedAt: now.value },
        { responsePhase: "recall_pending", questionShownAt: now.value },
      ],
    });
  });

  it("does not complete the final item until Finish/Next", async () => {
    const { service, repository } = setup();
    const started = await start(service, 1);
    const reveal = await service.answer({ sessionId: started.question.sessionId, sequence: 1, result: "known" });

    expect(reveal.status).toBe("reveal");
    expect((await repository.getSession(started.question.sessionId))?.status).toBe("active");

    const completed = await service.next({ sessionId: started.question.sessionId, sequence: 1 });
    expect(completed).toMatchObject({
      status: "completed",
      summary: { answeredCount: 1, knownCount: 1 },
    });
    expect((await repository.getSession(started.question.sessionId))?.status).toBe("completed");

    await expect(service.next({ sessionId: started.question.sessionId, sequence: 1 })).resolves.toEqual(completed);
  });

  it("records Hint as support without exposing meaning before recall", async () => {
    const { service, repository, now } = setup();
    const started = await start(service, 1);
    now.value = new Date("2026-06-12T00:00:03.000Z");

    const hinted = await service.showHint({ sessionId: started.question.sessionId, sequence: 1 });
    expect(hinted.status).toBe("question");
    if (hinted.status === "question") {
      expect(hinted.question.hintUsed).toBe(true);
      expect(formatReviewQuestion(hinted.question).text).not.toContain("meaning1");
    }

    now.value = new Date("2026-06-12T00:00:08.000Z");
    await service.answer({ sessionId: started.question.sessionId, sequence: 1, result: "unknown" });
    expect(await repository.getAnswer(started.question.sessionId, 1)).toMatchObject({
      hintUsed: true,
      responseTimeMs: 8000,
    });
  });

  it("sets response time to null after ten minutes using persisted question_shown_at", async () => {
    const { service, repository, now } = setup();
    const started = await start(service, 1);
    now.value = new Date("2026-06-12T00:11:00.000Z");

    await service.answer({ sessionId: started.question.sessionId, sequence: 1, result: "known" });
    expect(await repository.getAnswer(started.question.sessionId, 1)).toMatchObject({ responseTimeMs: null });
  });

  it("restores a durable meaning reveal when an exposure session is reopened", async () => {
    const { service } = setup();
    const started = await service.startSession({
      userId: "user_1",
      sourceExposureBatchId: "batch_1",
      candidates: makeItems(1),
    });
    if (started.status !== "question") throw new Error("Expected question");
    await service.answer({ sessionId: started.question.sessionId, sequence: 1, result: "unsure" });

    const resumed = await service.startSession({
      userId: "user_1",
      sourceExposureBatchId: "batch_1",
      candidates: makeItems(1),
    });
    expect(resumed.status).toBe("reveal");
    if (resumed.status === "reveal") expect(resumed.reveal.answer.result).toBe("unsure");
  });

  it("expires inactive sessions", async () => {
    const { service, now } = setup();
    const started = await start(service, 1);
    now.value = new Date("2026-06-12T00:31:00.000Z");

    await expect(service.answer({ sessionId: started.question.sessionId, sequence: 1, result: "known" })).resolves.toEqual({
      status: "stale",
      message: "This review is no longer active.\nKeep going from the next notification.",
    });
  });
});

class MutableNow {
  constructor(public value: Date) {}
}

function setup() {
  const now = new MutableNow(new Date("2026-06-12T00:00:00.000Z"));
  const repository = new InMemoryReviewRepository();
  return {
    now,
    repository,
    service: new ReviewService({ repository, now: () => now.value }),
  };
}

async function start(service: ReviewService, count: number) {
  const result = await service.startSession({ userId: "user_1", candidates: makeItems(count), requestedCount: count });
  if (result.status !== "question") throw new Error("Expected question");
  return result;
}

function makeItems(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: `vocab_${index + 1}`,
    term: `word${index + 1}`,
    meaning: `meaning${index + 1}`,
  }));
}
