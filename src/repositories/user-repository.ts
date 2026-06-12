import type { TelegramProfile, TodaySummary, UserRecord, UserSettingsRecord, UserStatus } from "../domain/types.js";
import type { LocalDate } from "../time/local-date.js";

export type EnsureUserResult = {
  user: UserRecord;
  settings: UserSettingsRecord;
  created: boolean;
};

export type UpdateUserSettingsInput = Partial<
  Pick<UserSettingsRecord, "dailyTargetCount" | "allowedWindowStart" | "allowedWindowEnd" | "maxPingsPerDay">
>;

export type UserRepository = {
  ensureUserWithSettings(profile: TelegramProfile): Promise<EnsureUserResult>;
  updateSettings(userId: string, input: UpdateUserSettingsInput): Promise<UserSettingsRecord>;
  setUserStatus(userId: string, status: Extract<UserStatus, "active" | "paused">): Promise<UserRecord>;
  getTodaySummary(userId: string, learningDate: LocalDate): Promise<TodaySummary>;
};
