import type { LocalDate } from "../time/local-date.js";

export type LearningProfileLanguage = {
  targetLanguage: string;
  explanationLanguage: string;
  englishFallbackEnabled: boolean;
};

export type ScheduledLearningProfileLanguage = LearningProfileLanguage & {
  effectiveDate: LocalDate;
};

export type LearningProfileLanguageState = {
  active: LearningProfileLanguage | null;
  scheduled: ScheduledLearningProfileLanguage | null;
};

export type LearningProfileLanguageRepository = {
  getLanguageState(userId: string): Promise<LearningProfileLanguageState>;
  scheduleLanguageSwitch(input: {
    userId: string;
    targetLanguage: string;
    explanationLanguage: string;
    effectiveDate: LocalDate;
  }): Promise<LearningProfileLanguageState>;
  setEnglishFallback(input: { userId: string; enabled: boolean }): Promise<LearningProfileLanguageState>;
};

export type ParsedLanguageCommand =
  | { ok: true; action: "show" }
  | { ok: true; action: "switch"; targetLanguage: string; explanationLanguage: string }
  | { ok: true; action: "fallback"; enabled: boolean }
  | { ok: false };

const isoLanguageCodePattern = /^[a-z]{2,3}$/;

export function parseLanguageCommand(input: string): ParsedLanguageCommand {
  const tokens = input.trim().split(/\s+/);
  if (tokens.length === 0 || !/^\/language(?:@[A-Za-z0-9_]+)?$/i.test(tokens[0] ?? "")) {
    return { ok: false };
  }

  if (tokens.length === 1) {
    return { ok: true, action: "show" };
  }

  const action = tokens[1]?.toLocaleLowerCase("en-US");
  if (action === "switch" && tokens.length === 4) {
    const targetLanguage = normalizeLanguageCode(tokens[2] ?? "");
    const explanationLanguage = normalizeLanguageCode(tokens[3] ?? "");
    if (!targetLanguage || !explanationLanguage) {
      return { ok: false };
    }
    return { ok: true, action: "switch", targetLanguage, explanationLanguage };
  }

  if (action === "fallback" && tokens.length === 4 && normalizeLanguageCode(tokens[2] ?? "") === "en") {
    const value = tokens[3]?.toLocaleLowerCase("en-US");
    if (value === "on" || value === "off") {
      return { ok: true, action: "fallback", enabled: value === "on" };
    }
  }

  return { ok: false };
}

export function formatLanguageState(state: LearningProfileLanguageState): string {
  const lines = ["Learning languages", ""];
  if (state.active) {
    lines.push(`Active: ${formatPair(state.active)}`);
    lines.push(`English fallback: ${state.active.englishFallbackEnabled ? "on (opted in)" : "off"}`);
  } else {
    lines.push("Active: not selected");
    lines.push("English fallback: off");
  }

  if (state.scheduled) {
    lines.push(`Scheduled: ${formatPair(state.scheduled)} from ${state.scheduled.effectiveDate}`);
  } else {
    lines.push("Scheduled: none");
  }

  lines.push("", "Examples:", "/language switch de ko", "/language fallback en on");
  return lines.join("\n");
}

export function formatLanguageError(): string {
  return [
    "I could not update the language profile.",
    "",
    "Use a 2- or 3-letter ISO language code:",
    "/language switch de ko",
    "/language fallback en on",
    "/language fallback en off",
  ].join("\n");
}

function normalizeLanguageCode(value: string): string | null {
  const normalized = value.trim().toLocaleLowerCase("en-US");
  return isoLanguageCodePattern.test(normalized) ? normalized : null;
}

function formatPair(profile: Pick<LearningProfileLanguage, "targetLanguage" | "explanationLanguage">): string {
  return `${profile.targetLanguage} -> ${profile.explanationLanguage}`;
}
