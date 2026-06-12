import {
  defaultAllowedWindowEnd,
  defaultAllowedWindowStart,
  defaultDailyTargetCount,
  defaultMaxPingsPerDay,
  defaultMinPingIntervalMinutes,
  defaultUserTimezone,
} from "../domain/defaults.js";
import type {
  TelegramProfile,
  TodaySummary,
  UserRecord,
  UserSettingsRecord,
  UserStatus,
  VocabularyItemRecord,
} from "../domain/types.js";
import type { LocalDate } from "../time/local-date.js";
import type { EnsureUserResult, UserRepository } from "./user-repository.js";
import type { UpdateUserSettingsInput } from "./user-repository.js";
import type { AddVocabularyResult, ArchiveVocabularyResult, VocabularyRepository } from "./vocabulary-repository.js";

export class InMemoryUserRepository implements UserRepository {
  private usersByTelegramId = new Map<string, UserRecord>();
  private settingsByUserId = new Map<string, UserSettingsRecord>();

  constructor(private readonly vocabularyRepository?: InMemoryVocabularyRepository) {}

  async ensureUserWithSettings(profile: TelegramProfile): Promise<EnsureUserResult> {
    const existing = this.usersByTelegramId.get(profile.telegramUserId);
    if (existing) {
      return {
        user: existing,
        settings: this.settingsByUserId.get(existing.id) ?? createDefaultSettings(existing.id),
        created: false,
      };
    }

    const user: UserRecord = {
      id: `user_${this.usersByTelegramId.size + 1}`,
      telegramUserId: profile.telegramUserId,
      timezone: defaultUserTimezone,
      status: "active",
      ...(profile.username ? { username: profile.username } : {}),
      ...(profile.firstName ? { firstName: profile.firstName } : {}),
    };
    const settings = createDefaultSettings(user.id);

    this.usersByTelegramId.set(profile.telegramUserId, user);
    this.settingsByUserId.set(user.id, settings);

    return { user, settings, created: true };
  }

  async setUserStatus(userId: string, status: Extract<UserStatus, "active" | "paused">): Promise<UserRecord> {
    const user = [...this.usersByTelegramId.values()].find((candidate) => candidate.id === userId);
    if (!user) {
      throw new Error(`User not found: ${userId}`);
    }

    const updated = { ...user, status };
    this.usersByTelegramId.set(user.telegramUserId, updated);
    return updated;
  }

  async updateSettings(userId: string, input: UpdateUserSettingsInput): Promise<UserSettingsRecord> {
    const settings = this.settingsByUserId.get(userId);
    if (!settings) {
      throw new Error(`User settings not found: ${userId}`);
    }

    const updated = {
      ...settings,
      ...input,
    };
    this.settingsByUserId.set(userId, updated);
    return updated;
  }

  async getTodaySummary(userId: string, learningDate: LocalDate): Promise<TodaySummary> {
    const user = [...this.usersByTelegramId.values()].find((candidate) => candidate.id === userId);
    if (!user) {
      throw new Error(`User not found: ${userId}`);
    }

    const activeVocabularyCount = this.vocabularyRepository?.countActiveVocabulary(userId) ?? 0;
    const settings = this.settingsByUserId.get(userId) ?? createDefaultSettings(userId);
    return {
      learningDate,
      targetCount: settings.dailyTargetCount,
      activeVocabularyCount,
      exposedCount: 0,
      reviewedCount: 0,
      carryoverCount: 0,
      backlogCount: 0,
      userStatus: user.status,
    };
  }
}

export class InMemoryVocabularyRepository implements VocabularyRepository {
  private itemsByUserId = new Map<string, VocabularyItemRecord[]>();

  async addVocabulary(input: { userId: string; term: string; meaning: string }): Promise<AddVocabularyResult> {
    const normalizedTerm = normalizeTerm(input.term);
    const items = this.itemsByUserId.get(input.userId) ?? [];
    const existing = items.find((item) => normalizeTerm(item.term) === normalizedTerm);

    if (existing) {
      if (existing.status === "archived") {
        const updated = {
          ...existing,
          term: input.term.trim(),
          normalizedTerm,
          meaning: input.meaning.trim(),
          status: "active" as const,
        };
        this.itemsByUserId.set(
          input.userId,
          items.map((item) => (item.id === existing.id ? updated : item)),
        );
        return { status: "reactivated", item: updated };
      }
      return { status: "duplicate", item: existing };
    }

    const item: VocabularyItemRecord = {
      id: `vocab_${items.length + 1}`,
      userId: input.userId,
      term: input.term.trim(),
      normalizedTerm,
      meaning: input.meaning.trim(),
      status: "active",
    };

    this.itemsByUserId.set(input.userId, [...items, item]);
    return { status: "created", item };
  }

  async archiveVocabulary(input: { userId: string; term: string }): Promise<ArchiveVocabularyResult> {
    const normalizedTerm = normalizeTerm(input.term);
    const items = this.itemsByUserId.get(input.userId) ?? [];
    const existing = items.find((item) => normalizeTerm(item.term) === normalizedTerm && item.status === "active");

    if (!existing) {
      return { status: "not_found" };
    }

    const updated = { ...existing, status: "archived" as const };
    this.itemsByUserId.set(
      input.userId,
      items.map((item) => (item.id === existing.id ? updated : item)),
    );
    return { status: "archived", item: updated };
  }

  async listActiveVocabulary(userId: string, limit: number): Promise<VocabularyItemRecord[]> {
    return (this.itemsByUserId.get(userId) ?? []).filter((item) => item.status === "active").slice(0, limit);
  }

  countActiveVocabulary(userId: string): number {
    return (this.itemsByUserId.get(userId) ?? []).filter((item) => item.status === "active").length;
  }
}

function createDefaultSettings(userId: string): UserSettingsRecord {
  return {
    userId,
    dailyTargetCount: defaultDailyTargetCount,
    allowedWindowStart: defaultAllowedWindowStart,
    allowedWindowEnd: defaultAllowedWindowEnd,
    maxPingsPerDay: defaultMaxPingsPerDay,
    minPingIntervalMinutes: defaultMinPingIntervalMinutes,
    carryoverEnabled: true,
  };
}

function normalizeTerm(term: string): string {
  return term.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}
