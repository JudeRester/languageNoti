import type { LocalDate, LocalTime } from "../time/local-date.js";

export type UserStatus = "active" | "paused" | "blocked";
export type VocabularyStatus = "active" | "archived";
export type LearningProfileStatus = "active" | "paused" | "archived";
export type VocabularySourceType = "manual" | "corpus";
export type VocabularyIdentityType = "custom_sense" | "corpus_sense";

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
  uiLanguage: string;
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
  /** Fixed words per exposure ping. Null = auto (derived from target/pings). */
  batchSizeOverride?: number | null;
  /** Words checked in a review session started from an exposure. */
  reviewCount: number;
};

export type LearningProfileRecord = {
  id: string;
  userId: string;
  targetLanguage: string;
  explanationLanguage: string;
  fallbackLanguage: string | null;
  fallbackOptIn: boolean;
  revision: number;
  dailyTargetCount: number;
  carryoverEnabled: boolean;
  scheduledActivationOn: LocalDate | null;
  status: LearningProfileStatus;
};

export type VocabularyItemRecord = {
  id: string;
  userId: string;
  learningProfileId?: string | null;
  term: string;
  normalizedTerm: string;
  meaning: string;
  meaningLanguage?: string | null;
  article?: string | null;
  exampleText?: string | null;
  exampleLanguage?: string | null;
  sourceType?: VocabularySourceType;
  identityType?: VocabularyIdentityType;
  identityKey?: string | null;
  corpusReleaseId?: string | null;
  corpusSenseId?: string | null;
  selectedGlossId?: string | null;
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
  learningProfileId?: string;
  targetLanguage?: string;
  explanationLanguage?: string;
};
