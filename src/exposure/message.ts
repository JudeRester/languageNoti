import type { PlannerVocabularyCandidate } from "../scheduler/planner.js";

export type ExposureMessage = {
  text: string;
  replyMarkup: {
    inline_keyboard: Array<Array<{ text: string; callback_data: string }>>;
  };
};

export function formatExposureMessage(input: {
  items: PlannerVocabularyCandidate[];
  reviewCallbackData: string;
  readOnlyCallbackData: string;
}): ExposureMessage {
  if (input.items.length === 0) {
    throw new Error("Exposure message requires at least one item.");
  }
  if (input.items.length > 8) {
    throw new Error("Exposure message cannot contain more than 8 items.");
  }

  const lines = [
    `오늘의 단어 ${input.items.length}개`,
    "",
    ...input.items.map((item, index) => `${index + 1}. ${item.term} - ${item.meaning}`),
    "",
    "읽기만 해도 오늘 노출로 기록돼요.",
  ];

  return {
    text: lines.join("\n"),
    replyMarkup: {
      inline_keyboard: [
        [
          { text: "3개만 점검", callback_data: input.reviewCallbackData },
          { text: "오늘은 읽기만", callback_data: input.readOnlyCallbackData },
        ],
      ],
    },
  };
}
