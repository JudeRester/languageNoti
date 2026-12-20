import type { TodaySummary, VocabularyItemRecord } from "../domain/types.js";
import type { EnsureUserResult } from "../repositories/user-repository.js";

export function formatStartMessage(result: EnsureUserResult): string {
  if (result.created) {
    return [
      "Welcome. I will send a few words at a gentle pace.",
      "",
      "Add a word:",
      "/add inevitable - impossible to avoid",
      "",
      "Commands:",
      "/add word - meaning",
      "/remove word",
      "/list",
      "/today",
      "/settings",
      "/language",
      "/help",
    ].join("\n");
  }

  return [
    "Welcome back.",
    "",
    "See today's state with /today.",
    "Add a word with /add word - meaning.",
    "Remove a word with /remove word.",
    "Change learning settings with /settings.",
    "See or change learning languages with /language.",
  ].join("\n");
}

export function formatHelpMessage(): string {
  return [
    "Commands",
    "",
    "/add word - meaning : add a word",
    "/remove word : remove a word from active planning",
    "/list : show active words",
    "/today : show today's learning state",
    "/settings : show or change learning settings",
    "/language : show the active and scheduled language profile",
    "/language switch de ko : learn German with Korean meanings from your next local date",
    "/language fallback en on|off : explicitly opt in or out of English fallback",
    "/pause : pause notifications",
    "/resume : resume notifications",
  ].join("\n");
}

export function formatVocabularyList(items: VocabularyItemRecord[]): string {
  if (items.length === 0) {
    return ["No active words yet.", "", "Add one with /add word - meaning."].join("\n");
  }

  const rows = items.flatMap((item, index) => {
    const displayTerm = item.article ? `${item.article} ${item.term}` : item.term;
    const row = `${index + 1}. ${displayTerm} - ${item.meaning}`;
    return item.exampleText ? [row, `   예: ${item.exampleText}`] : [row];
  });

  return ["Active words", "", ...rows].join("\n");
}

export function formatTodaySummary(summary: TodaySummary): string {
  return [
    "Today",
    "",
    `Target: ${summary.targetCount}`,
    `Exposed: ${summary.exposedCount}`,
    `Reviewed: ${summary.reviewedCount}`,
    `Carryover: ${summary.carryoverCount}`,
    `Backlog: ${summary.backlogCount}`,
    `Active words: ${summary.activeVocabularyCount}`,
    `Notifications: ${summary.userStatus === "paused" ? "paused" : "active"}`,
    "",
    summary.userStatus === "paused" ? "Use /resume when you want notifications again." : "Read what feels useful. You can /pause anytime.",
  ].join("\n");
}
