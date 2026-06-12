import type { TelegramProfile, TodaySummary, UserRecord, UserSettingsRecord, UserStatus } from "../domain/types.js";
import type { LocalDate } from "../time/local-date.js";

export type EnsureUserResult = {
  user: UserRecord;
  settings: UserSettingsRecord;
  created: boolean;
};

export type UserRepository = {
  ensureUserWithSettings(profile: TelegramProfile): Promise<EnsureUserResult>;
  setUserStatus(userId: string, status: Extract<UserStatus, "active" | "paused">): Promise<UserRecord>;
  getTodaySummary(userId: string, learningDate: LocalDate): Promise<TodaySummary>;
};
