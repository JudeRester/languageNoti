import type { PlannerVocabularyCandidate } from "../scheduler/planner.js";

/** An exposure card item; article/example are optional enrichments. */
export type ExposureCardItem = PlannerVocabularyCandidate & {
  article?: string | null;
  example?: string | null;
};

export type ExposureMessage = {
  text: string;
  replyMarkup: {
    inline_keyboard: Array<Array<{ text: string; callback_data: string }>>;
  };
};

export function formatExposureMessage(input: {
  items: ExposureCardItem[];
  reviewCallbackData: string;
  readOnlyCallbackData: string;
  /** Words checked when the review button is pressed. Defaults to 3. */
  reviewCount?: number;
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
    ...input.items.flatMap((item, index) => {
      const term = item.article ? `${item.article} ${item.term}` : item.term;
      const row = `${index + 1}. ${term} - ${item.meaning}`;
      return item.example ? [row, `   예: ${item.example}`] : [row];
    }),
    "",
    "읽기만 해도 오늘 노출로 기록돼요.",
  ];

  const reviewCount = Math.min(input.reviewCount ?? 3, input.items.length);
  return {
    text: lines.join("\n"),
    replyMarkup: {
      inline_keyboard: [
        [
          { text: `${reviewCount}개만 점검`, callback_data: input.reviewCallbackData },
          { text: "오늘은 읽기만", callback_data: input.readOnlyCallbackData },
        ],
      ],
    },
  };
}
