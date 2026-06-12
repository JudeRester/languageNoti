import type { TodaySummary, VocabularyItemRecord } from "../domain/types.js";
import type { EnsureUserResult } from "../repositories/user-repository.js";

export function formatStartMessage(result: EnsureUserResult): string {
  if (result.created) {
    return [
      "안녕하세요. 단어를 조금씩 다시 보여드릴게요.",
      "",
      "단어 추가:",
      "/add inevitable - 피할 수 없는",
      "",
      "목록 보기: /list",
      "오늘 상태: /today",
      "도움말: /help",
    ].join("\n");
  }

  return ["다시 오셨어요.", "", "오늘 상태는 /today 에서 볼 수 있어요.", "새 단어는 /add word - meaning 형식으로 추가하면 됩니다."].join("\n");
}

export function formatHelpMessage(): string {
  return [
    "사용할 수 있는 명령어예요.",
    "",
    "/add word - meaning : 단어 추가",
    "/list : 등록한 단어 보기",
    "/today : 오늘 상태 보기",
    "/pause : 알림 잠시 멈추기",
    "/resume : 알림 다시 받기",
  ].join("\n");
}

export function formatVocabularyList(items: VocabularyItemRecord[]): string {
  if (items.length === 0) {
    return ["아직 등록한 단어가 없어요.", "", "/add word - meaning 형식으로 하나 추가해 볼 수 있어요."].join("\n");
  }

  return [
    "등록한 단어예요.",
    "",
    ...items.map((item, index) => `${index + 1}. ${item.term} - ${item.meaning}`),
  ].join("\n");
}

export function formatTodaySummary(summary: TodaySummary): string {
  return [
    "오늘 상태예요.",
    "",
    `오늘 목표: ${summary.targetCount}개`,
    `오늘 본 단어: ${summary.exposedCount}개`,
    `다시 확인한 단어: ${summary.reviewedCount}개`,
    `다음에 이어 볼 단어: ${summary.carryoverCount}개`,
    `기다리는 단어: ${summary.activeVocabularyCount}개`,
    `알림 상태: ${summary.userStatus === "paused" ? "쉬는 중" : "켜짐"}`,
    "",
    summary.userStatus === "paused"
      ? "원할 때 /resume 으로 다시 받을 수 있어요."
      : "오늘은 읽은 만큼만 이어가면 돼요.",
  ].join("\n");
}
