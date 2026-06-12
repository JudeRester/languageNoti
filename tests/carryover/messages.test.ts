import { describe, expect, it } from "vitest";
import { formatGentleTodaySummary, formatGoalAdjustmentSuggestion } from "../../src/carryover/messages.js";

describe("carryover messages", () => {
  it("formats today summary without pressure words", () => {
    const message = formatGentleTodaySummary({
      learningDate: "2026-06-12",
      targetCount: 10,
      activeVocabularyCount: 30,
      exposedCount: 6,
      reviewedCount: 2,
      carryoverCount: 4,
      backlogCount: 1,
      userStatus: "active",
    });

    expect(message).toContain("다음에 다시 보여줄 단어: 4개");
    expect(message).toContain("천천히 이어볼 단어: 1개");
    expect(message).not.toContain("실패");
    expect(message).not.toContain("밀림");
    expect(message).not.toContain("미처리");
    expect(message).not.toContain("backlog");
  });

  it("hides the backlog label when there are no backlog items", () => {
    const message = formatGentleTodaySummary({
      learningDate: "2026-06-12",
      targetCount: 10,
      activeVocabularyCount: 30,
      exposedCount: 10,
      reviewedCount: 2,
      carryoverCount: 0,
      backlogCount: 0,
      userStatus: "active",
    });

    expect(message).not.toContain("천천히 이어볼 단어");
  });

  it("formats a gentle goal adjustment suggestion", () => {
    const message = formatGoalAdjustmentSuggestion({ currentTarget: 10, suggestedMin: 6, suggestedMax: 8 });

    expect(message).toContain("알림을 조금 가볍게 맞춰볼까요?");
    expect(message).not.toContain("경고");
  });
});
