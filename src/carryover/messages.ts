import type { TodaySummary } from "../domain/types.js";

export function formatGentleTodaySummary(summary: TodaySummary): string {
  const lines = [
    `오늘은 ${summary.exposedCount}개를 봤어요.`,
    "",
    `오늘 본 단어: ${summary.exposedCount} / ${summary.targetCount}`,
    `가볍게 확인한 단어: ${summary.reviewedCount}개`,
    `다음에 다시 보여줄 단어: ${summary.carryoverCount}개`,
  ];

  if (summary.backlogCount > 0) {
    lines.push(`천천히 이어볼 단어: ${summary.backlogCount}개`);
  }

  lines.push(
    `알림 상태: ${summary.userStatus === "paused" ? "쉬는 중" : "켜짐"}`,
    "",
    summary.backlogCount > 0
      ? "괜찮아요. 못 본 단어는 내일 알림에 조금씩 섞어둘게요."
      : "오늘은 읽은 만큼만 이어가면 돼요.",
  );

  return lines.join("\n");
}

export function formatGoalAdjustmentSuggestion(input: { currentTarget: number; suggestedMin: number; suggestedMax: number }): string {
  return [
    "요즘 단어가 조금 쌓이고 있어요.",
    "",
    `지금 속도라면 하루 ${input.currentTarget}개보다 ${input.suggestedMin}~${input.suggestedMax}개가 더 편할 수 있어요.`,
    "알림을 조금 가볍게 맞춰볼까요?",
  ].join("\n");
}
