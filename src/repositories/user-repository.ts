import type {
  LearningProfileRecord,
  TelegramProfile,
  TodaySummary,
  UserRecord,
  UserSettingsRecord,
  UserStatus,
} from "../domain/types.js";
import type { LocalDate } from "../time/local-date.js";
import type { LearningProfileLanguageRepository } from "../bot/language-command.js";

export type EnsureUserResult = {
  user: UserRecord;
  settings: UserSettingsRecord;
  created: boolean;
};

export type UpdateUserSettingsInput = Partial<
  Pick<UserSettingsRecord, "dailyTargetCount" | "allowedWindowStart" | "allowedWindowEnd" | "maxPingsPerDay" | "carryoverEnabled" | "batchSizeOverride" | "reviewCount">
>;

export type LearningProfileInput = {
  targetLanguage: string;
  explanationLanguage: string;
  fallbackLanguage?: string | null;
  fallbackOptIn?: boolean;
  dailyTargetCount?: number;
  carryoverEnabled?: boolean;
};

export type UserRepository = LearningProfileLanguageRepository & {
  ensureUserWithSettings(profile: TelegramProfile): Promise<EnsureUserResult>;
  updateSettings(userId: string, input: UpdateUserSettingsInput): Promise<UserSettingsRecord>;
  setUserStatus(userId: string, status: Extract<UserStatus, "active" | "paused">): Promise<UserRecord>;
  getTodaySummary(userId: string, learningDate: LocalDate): Promise<TodaySummary>;
  getActiveLearningProfile(userId: string): Promise<LearningProfileRecord | null>;
  ensureLearningProfile(userId: string, input: LearningProfileInput): Promise<LearningProfileRecord>;
  activateScheduledLearningProfile(userId: string, learningDate: LocalDate): Promise<LearningProfileRecord | null>;
};
