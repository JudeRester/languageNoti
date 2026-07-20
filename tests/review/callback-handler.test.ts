import { describe, expect, it } from "vitest";
import { handleReviewCallback } from "../../src/review/callback-handler.js";
import type { ReviewService } from "../../src/review/review-service.js";
import type { ReviewActionResult } from "../../src/review/review-types.js";

const shownAt = new Date("2026-06-12T00:00:00.000Z");

describe("handleReviewCallback", () => {
  it("ignores non-review callbacks and rejects malformed review callbacks", async () => {
    await expect(handleReviewCallback(baseInput("ex:r:batch_1"))).resolves.toEqual({ handled: false });
    await expect(handleReviewCallback(baseInput("rv:a:bad"))).resolves.toMatchObject({
      handled: true,
      callbackText: "This review is stale.",
    });
  });

  it("records pre-reveal recall without depending on Telegram messageDate", async () => {
    const calls: unknown[] = [];
    const result = await handleReviewCallback({
      ...baseInput("rv:a:review_1:1:known"),
      messageDate: null,
      service: fakeService({
        answer: async (input) => {
          calls.push(input);
          return revealResult();
        },
      }),
    });

    expect(calls).toEqual([{ sessionId: "review_1", sequence: 1, result: "known" }]);
    expect(result).toMatchObject({
      handled: true,
      callbackText: "Recall recorded.",
      edit: { text: expect.stringContaining("meaning1") },
    });
  });

  it("handles Next and renders the next hidden-meaning question", async () => {
    const calls: unknown[] = [];
    const result = await handleReviewCallback({
      ...baseInput("rv:n:review_1:1"),
      service: fakeService({
        next: async (input) => {
          calls.push(input);
          return questionResult(2);
        },
      }),
    });

    expect(calls).toEqual([{ sessionId: "review_1", sequence: 1 }]);
    expect(result).toMatchObject({
      callbackText: "Next question.",
      edit: { text: expect.stringContaining("word2") },
    });
    if (result.handled) expect(result.edit.text).not.toContain("meaning2");
  });

  it("records Hint as support but does not reveal meaning", async () => {
    const result = await handleReviewCallback({
      ...baseInput("rv:h:review_1:1"),
      service: fakeService({ showHint: async () => questionResult(1, true) }),
    });
    expect(result).toMatchObject({ edit: { text: expect.stringContaining("Meaning cue:") } });
    if (result.handled) expect(result.edit.text).not.toContain("meaning1");
  });

  it("rejects callbacks belonging to another Telegram user", async () => {
    const result = await handleReviewCallback({
      ...baseInput("rv:a:review_1:1:known"),
      telegramUserId: "123",
      accessChecker: { isSessionOwnedByTelegramUser: async () => false },
    });
    expect(result).toMatchObject({
      handled: true,
      callbackText: "This review is stale.",
      edit: { text: expect.stringContaining("different Telegram user") },
    });
  });

  it("formats completed summaries and stale responses", async () => {
    const completed = await handleReviewCallback({
      ...baseInput("rv:n:review_1:1"),
      service: fakeService({
        next: async () => ({
          status: "completed",
          summary: { answeredCount: 1, knownCount: 1, unsureCount: 0, unknownCount: 0, weakCount: 0 },
        }),
      }),
    });
    expect(completed).toMatchObject({ edit: { text: expect.stringContaining("Answered: 1") } });

    const stale = await handleReviewCallback({
      ...baseInput("rv:a:review_1:1:known"),
      service: fakeService({ answer: async () => ({ status: "stale", message: "stale" }) }),
    });
    expect(stale).toMatchObject({ callbackText: "This review is stale.", edit: { text: "stale" } });
  });
});

function baseInput(data: string) {
  return {
    data,
    messageDate: shownAt,
    service: fakeService({}),
  };
}

function fakeService(overrides: {
  showHint?: ReviewService["showHint"];
  answer?: ReviewService["answer"];
  next?: ReviewService["next"];
  abandon?: ReviewService["abandon"];
}): ReviewService {
  return {
    showHint: overrides.showHint ?? (async () => questionResult()),
    answer: overrides.answer ?? (async () => revealResult()),
    next: overrides.next ?? (async () => questionResult(2)),
    abandon:
      overrides.abandon ??
      (async () => ({
        status: "completed",
        summary: { answeredCount: 0, knownCount: 0, unsureCount: 0, unknownCount: 0, weakCount: 0 },
      })),
  } as ReviewService;
}

function questionResult(sequence = 1, hintUsed = false): ReviewActionResult {
  return {
    status: "question",
    question: {
      sessionId: "review_1",
      sequence,
      totalCount: 2,
      item: { id: `vocab_${sequence}`, term: `word${sequence}`, meaning: `meaning${sequence}` },
      hintUsed,
      promptVersion: "review-recall-v2",
      questionShownAt: shownAt,
    },
  };
}

function revealResult(): ReviewActionResult {
  return {
    status: "reveal",
    reveal: {
      sessionId: "review_1",
      sequence: 1,
      totalCount: 2,
      item: { id: "vocab_1", term: "word1", meaning: "meaning1" },
      answer: {
        sessionId: "review_1",
        vocabularyItemId: "vocab_1",
        sequence: 1,
        result: "known",
        responseTimeMs: 1000,
        hintUsed: false,
        answeredAt: shownAt,
      },
      promptVersion: "review-recall-v2",
      meaningRevealedAt: shownAt,
    },
  };
}
