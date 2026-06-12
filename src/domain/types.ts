import type { LocalDate, LocalTime } from "../time/local-date.js";

export type UserStatus = "active" | "paused" | "blocked";
export type VocabularyStatus = "active" | "archived";

export type TelegramProfile = {
  telegramUserId: string;
  username?: string;
  firstName?: string;
};

export type UserRecord = {
  id: string;
  telegramUserId: string;
  username?: string;
  firstName?: string;
  timezone: string;
  status: UserStatus;
};

export type UserSettingsRecord = {
  userId: string;
  dailyTargetCount: number;
  allowedWindowStart: LocalTime;
  allowedWindowEnd: LocalTime;
  maxPingsPerDay: number;
  minPingIntervalMinutes: number;
  carryoverEnabled: boolean;
};

export type VocabularyItemRecord = {
  id: string;
  userId: string;
  term: string;
  normalizedTerm: string;
  meaning: string;
  status: VocabularyStatus;
};

export type TodaySummary = {
  learningDate: LocalDate;
  targetCount: number;
  activeVocabularyCount: number;
  exposedCount: number;
  reviewedCount: number;
  carryoverCount: number;
  backlogCount: number;
  userStatus: UserStatus;
};
