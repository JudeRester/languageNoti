import { describe, expect, it } from "vitest";
import { formatExposureMessage } from "../../src/exposure/message.js";

describe("formatExposureMessage", () => {
  it("renders a lightweight exposure message", () => {
    const message = formatExposureMessage({
      items: [
        { id: "v1", term: "inevitable", meaning: "피할 수 없는" },
        { id: "v2", term: "subtle", meaning: "미묘한" },
      ],
      reviewCallbackData: "ex:r:b1",
      readOnlyCallbackData: "ex:read:b1",
    });

    expect(message.text).toContain("오늘의 단어 2개");
    expect(message.text).toContain("1. inevitable - 피할 수 없는");
    expect(message.text).toContain("읽기만 해도 오늘 노출로 기록돼요.");
    expect(message.text).not.toContain("실패");
    expect(message.replyMarkup.inline_keyboard[0]?.[0]?.text).toBe("2개만 점검");
    expect(message.replyMarkup.inline_keyboard[0]?.[1]?.text).toBe("오늘은 읽기만");
  });

  it("renders an article prefix and example line when present", () => {
    const message = formatExposureMessage({
      items: [
        { id: "v1", term: "Apfel", meaning: "사과", article: "der", example: "Der Apfel ist rot." },
        { id: "v2", term: "Haus", meaning: "집", article: "das" },
      ],
      reviewCallbackData: "ex:r:b1",
      readOnlyCallbackData: "ex:read:b1",
    });
    expect(message.text).toContain("1. der Apfel - 사과");
    expect(message.text).toContain("예: Der Apfel ist rot.");
    expect(message.text).toContain("2. das Haus - 집");
  });

  it("rejects batches larger than 8 items", () => {
    expect(() =>
      formatExposureMessage({
        items: Array.from({ length: 9 }, (_, index) => ({
          id: `v${index}`,
          term: `word${index}`,
          meaning: `meaning${index}`,
        })),
        reviewCallbackData: "ex:r:b1",
        readOnlyCallbackData: "ex:read:b1",
      }),
    ).toThrow(/more than 8/);
  });
});
