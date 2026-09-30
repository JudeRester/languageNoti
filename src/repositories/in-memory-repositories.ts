import { createHash } from "node:crypto";
import {
  defaultAllowedWindowEnd,
  defaultAllowedWindowStart,
  defaultDailyTargetCount,
  defaultMaxPingsPerDay,
  defaultMinPingIntervalMinutes,
  defaultUserTimezone,
} from "../domain/defaults.js";
import type {
  LearningProfileRecord,
  TelegramProfile,
  TodaySummary,
  UserRecord,
  UserSettingsRecord,
  UserStatus,
  VocabularyItemRecord,
} from "../domain/types.js";
import type { LocalDate } from "../time/local-date.js";
import type { LearningProfileLanguageState } from "../bot/language-command.js";
import type {
  EnsureUserResult,
  LearningProfileInput,
  UpdateUserSettingsInput,
  UserRepository,
} from "./user-repository.js";
import type {
  AddVocabularyInput,
  AddVocabularyResult,
  ArchiveVocabularyResult,
  VocabularyRepository,
} from "./vocabulary-repository.js";

export class InMemoryUserRepository implements UserRepository {
  private usersByTelegramId = new Map<string, UserRecord>();
  private settingsByUserId = new Map<string, UserSettingsRecord>();
  private profilesByUserId = new Map<string, LearningProfileRecord[]>();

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
      uiLanguage: "ko",
      timezone: defaultUserTimezone,
      status: "active",
      ...(profile.username ? { username: profile.username } : {}),
      ...(profile.firstName ? { firstName: profile.firstName } : {}),
    };
    const settings = createDefaultSettings(user.id);
    const learningProfile = createProfile(user.id, {
      targetLanguage: "de",
      explanationLanguage: "ko",
    }, "active", 1);

    this.usersByTelegramId.set(profile.telegramUserId, user);
    this.settingsByUserId.set(user.id, settings);
    this.profilesByUserId.set(user.id, [learningProfile]);
    this.vocabularyRepository?.registerProfile(learningProfile);
    return { user, settings, created: true };
  }

  async setUserStatus(userId: string, status: Extract<UserStatus, "active" | "paused">): Promise<UserRecord> {
    const user = this.findUser(userId);
    const updated = { ...user, status };
    this.usersByTelegramId.set(user.telegramUserId, updated);
    return updated;
  }

  async updateSettings(userId: string, input: UpdateUserSettingsInput): Promise<UserSettingsRecord> {
    const settings = this.settingsByUserId.get(userId);
    if (!settings) {
      throw new Error(`User settings not found: ${userId}`);
    }
    const updated = { ...settings, ...input };
    this.settingsByUserId.set(userId, updated);
    const active = await this.getActiveLearningProfile(userId);
    if (active && (input.dailyTargetCount !== undefined || input.carryoverEnabled !== undefined)) {
      this.replaceProfile({
        ...active,
        dailyTargetCount: input.dailyTargetCount ?? active.dailyTargetCount,
        carryoverEnabled: input.carryoverEnabled ?? active.carryoverEnabled,
        revision: active.revision + 1,
      });
    }
    return updated;
  }

  async getActiveLearningProfile(userId: string): Promise<LearningProfileRecord | null> {
    return this.profilesByUserId.get(userId)?.find((profile) => profile.status === "active") ?? null;
  }

  async ensureLearningProfile(userId: string, input: LearningProfileInput): Promise<LearningProfileRecord> {
    this.findUser(userId);
    const targetLanguage = normalizeLanguage(input.targetLanguage);
    const explanationLanguage = normalizeLanguage(input.explanationLanguage);
    const profiles = this.profilesByUserId.get(userId) ?? [];
    const existing = profiles.find(
      (profile) => profile.targetLanguage === targetLanguage && profile.explanationLanguage === explanationLanguage,
    );
    if (existing) {
      return existing;
    }
    const created = createProfile(
      userId,
      { ...input, targetLanguage, explanationLanguage },
      profiles.some((profile) => profile.status === "active") ? "paused" : "active",
      profiles.length + 1,
    );
    this.profilesByUserId.set(userId, [...profiles, created]);
    this.vocabularyRepository?.registerProfile(created);
    return created;
  }

  async getLanguageState(userId: string): Promise<LearningProfileLanguageState> {
    const profiles = this.profilesByUserId.get(userId) ?? [];
    const active = profiles.find((profile) => profile.status === "active");
    const scheduled = profiles.find(
      (profile) => profile.status !== "active" && profile.scheduledActivationOn !== null,
    );
    return {
      active: active
        ? {
            targetLanguage: active.targetLanguage,
            explanationLanguage: active.explanationLanguage,
            englishFallbackEnabled: active.fallbackOptIn && active.fallbackLanguage === "en",
          }
        : null,
      scheduled: scheduled?.scheduledActivationOn
        ? {
            targetLanguage: scheduled.targetLanguage,
            explanationLanguage: scheduled.explanationLanguage,
            englishFallbackEnabled: scheduled.fallbackOptIn && scheduled.fallbackLanguage === "en",
            effectiveDate: scheduled.scheduledActivationOn,
          }
        : null,
    };
  }

  async scheduleLanguageSwitch(input: {
    userId: string;
    targetLanguage: string;
    explanationLanguage: string;
    effectiveDate: LocalDate;
  }): Promise<LearningProfileLanguageState> {
    const profile = await this.ensureLearningProfile(input.userId, input);
    if (profile.status === "active") {
      return this.getLanguageState(input.userId);
    }
    const updated = {
      ...profile,
      scheduledActivationOn: input.effectiveDate,
      revision: profile.revision + 1,
    };
    this.replaceProfile(updated);
    return this.getLanguageState(input.userId);
  }

  async setEnglishFallback(input: { userId: string; enabled: boolean }): Promise<LearningProfileLanguageState> {
    const active = await this.getActiveLearningProfile(input.userId);
    if (!active) {
      throw new Error(`No active learning profile for user ${input.userId}.`);
    }
    this.replaceProfile({
      ...active,
      fallbackOptIn: input.enabled,
      fallbackLanguage: input.enabled ? "en" : null,
      revision: active.revision + 1,
    });
    return this.getLanguageState(input.userId);
  }

  async activateScheduledLearningProfile(userId: string, learningDate: LocalDate): Promise<LearningProfileRecord | null> {
    const profiles = this.profilesByUserId.get(userId) ?? [];
    const due = profiles
      .filter(
        (profile) =>
          profile.status === "paused" &&
          profile.scheduledActivationOn !== null &&
          profile.scheduledActivationOn <= learningDate,
      )
      .sort((a, b) => (a.scheduledActivationOn ?? "").localeCompare(b.scheduledActivationOn ?? ""))
      .at(-1);
    if (!due) {
      return this.getActiveLearningProfile(userId);
    }
    const updatedProfiles = profiles.map((profile) => {
      if (profile.id === due.id) {
        return { ...profile, status: "active" as const, scheduledActivationOn: null, revision: profile.revision + 1 };
      }
      return profile.status === "active" ? { ...profile, status: "paused" as const } : profile;
    });
    this.profilesByUserId.set(userId, updatedProfiles);
    const active = updatedProfiles.find((profile) => profile.id === due.id) ?? null;
    if (active) {
      this.vocabularyRepository?.registerProfile(active);
    }
    return active;
  }

  async getTodaySummary(userId: string, learningDate: LocalDate): Promise<TodaySummary> {
    const user = this.findUser(userId);
    const activeProfile = await this.getActiveLearningProfile(userId);
    const settings = this.settingsByUserId.get(userId) ?? createDefaultSettings(userId);
    return {
      learningDate,
      targetCount: activeProfile?.dailyTargetCount ?? settings.dailyTargetCount,
      activeVocabularyCount: this.vocabularyRepository?.countActiveVocabulary(userId, activeProfile?.id) ?? 0,
      exposedCount: 0,
      reviewedCount: 0,
      carryoverCount: 0,
      backlogCount: 0,
      userStatus: user.status,
      ...(activeProfile
        ? {
            learningProfileId: activeProfile.id,
            targetLanguage: activeProfile.targetLanguage,
            explanationLanguage: activeProfile.explanationLanguage,
          }
        : {}),
    };
  }

  private findUser(userId: string): UserRecord {
    const user = [...this.usersByTelegramId.values()].find((candidate) => candidate.id === userId);
    if (!user) {
      throw new Error(`User not found: ${userId}`);
    }
    return user;
  }

  private replaceProfile(updated: LearningProfileRecord): void {
    const profiles = this.profilesByUserId.get(updated.userId) ?? [];
    this.profilesByUserId.set(
      updated.userId,
      profiles.map((profile) => (profile.id === updated.id ? updated : profile)),
    );
    this.vocabularyRepository?.registerProfile(updated);
  }
}

export class InMemoryVocabularyRepository implements VocabularyRepository {
  private itemsByUserId = new Map<string, VocabularyItemRecord[]>();
  private profilesById = new Map<string, LearningProfileRecord>();

  registerProfile(profile: LearningProfileRecord): void {
    this.profilesById.set(profile.id, profile);
  }

  async addVocabulary(input: AddVocabularyInput): Promise<AddVocabularyResult> {
    const profile = this.resolveProfile(input.userId, input.learningProfileId);
    const normalizedTerm = normalizeTerm(input.term, profile.targetLanguage);
    const identityKey =
      input.customSenseKey ??
      (input.corpus
        ? `corpus:${input.corpus.releaseId}:${input.corpus.senseId}:${input.corpus.selectedGlossId ?? "-"}`
        : customSenseIdentity(normalizedTerm, input.meaning));
    const items = this.itemsByUserId.get(input.userId) ?? [];
    const existing = items.find(
      (item) => item.learningProfileId === profile.id && item.identityKey === identityKey,
    );

    if (existing) {
      if (existing.status === "archived") {
        const updated = {
          ...existing,
          term: input.term.trim().normalize("NFC"),
          normalizedTerm,
          meaning: input.meaning.trim().normalize("NFC"),
          meaningLanguage: normalizeLanguage(input.meaningLanguage ?? profile.explanationLanguage),
          ...(input.article !== undefined ? { article: input.article } : {}),
          ...(input.exampleText !== undefined ? { exampleText: input.exampleText } : {}),
          ...(input.exampleLanguage !== undefined ? { exampleLanguage: input.exampleLanguage } : {}),
          status: "active" as const,
        };
        this.replaceItem(input.userId, updated);
        return { status: "reactivated", item: updated };
      }
      return { status: "duplicate", item: existing };
    }

    const item: VocabularyItemRecord = {
      id: `vocab_${items.length + 1}`,
      userId: input.userId,
      learningProfileId: profile.id,
      term: input.term.trim().normalize("NFC"),
      normalizedTerm,
      meaning: input.meaning.trim().normalize("NFC"),
      meaningLanguage: normalizeLanguage(input.meaningLanguage ?? profile.explanationLanguage),
      article: input.article ?? null,
      exampleText: input.exampleText ?? null,
      exampleLanguage: input.exampleLanguage ?? (input.exampleText ? normalizeLanguage(profile.targetLanguage) : null),
      sourceType: input.corpus ? "corpus" : "manual",
      identityType: input.corpus ? "corpus_sense" : "custom_sense",
      identityKey,
      corpusReleaseId: input.corpus?.releaseId ?? null,
      corpusSenseId: input.corpus?.senseId ?? null,
      selectedGlossId: input.corpus?.selectedGlossId ?? null,
      status: "active",
    };
    this.itemsByUserId.set(input.userId, [...items, item]);
    return { status: "created", item };
  }

  async archiveVocabulary(input: { userId: string; term: string; learningProfileId?: string }): Promise<ArchiveVocabularyResult> {
    const profile = this.resolveProfile(input.userId, input.learningProfileId);
    const normalizedTerm = normalizeTerm(input.term, profile.targetLanguage);
    const existing = (this.itemsByUserId.get(input.userId) ?? []).find(
      (item) =>
        item.learningProfileId === profile.id &&
        item.normalizedTerm === normalizedTerm &&
        item.status === "active",
    );
    if (!existing) {
      return { status: "not_found" };
    }
    const updated = { ...existing, status: "archived" as const };
    this.replaceItem(input.userId, updated);
    return { status: "archived", item: updated };
  }

  async listActiveVocabulary(userId: string, limit: number, learningProfileId?: string): Promise<VocabularyItemRecord[]> {
    const profile = this.resolveProfile(userId, learningProfileId);
    return (this.itemsByUserId.get(userId) ?? [])
      .filter((item) => item.learningProfileId === profile.id && item.status === "active")
      .slice(0, limit);
  }

  countActiveVocabulary(userId: string, learningProfileId?: string): number {
    const profileId =
      learningProfileId ??
      [...this.profilesById.values()].find((profile) => profile.userId === userId && profile.status === "active")?.id;
    return (this.itemsByUserId.get(userId) ?? []).filter(
      (item) => item.status === "active" && (!profileId || item.learningProfileId === profileId),
    ).length;
  }

  private resolveProfile(userId: string, learningProfileId?: string): LearningProfileRecord {
    const profile = learningProfileId
      ? this.profilesById.get(learningProfileId)
      : [...this.profilesById.values()].find(
          (candidate) => candidate.userId === userId && candidate.status === "active",
        );
    if (!profile || profile.userId !== userId) {
      throw new Error(`No active learning profile for user ${userId}.`);
    }
    return profile;
  }

  private replaceItem(userId: string, updated: VocabularyItemRecord): void {
    this.itemsByUserId.set(
      userId,
      (this.itemsByUserId.get(userId) ?? []).map((item) => (item.id === updated.id ? updated : item)),
    );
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
    batchSizeOverride: null,
    reviewCount: 3,
  };
}

function createProfile(
  userId: string,
  input: LearningProfileInput,
  status: LearningProfileRecord["status"],
  sequence: number,
): LearningProfileRecord {
  return {
    id: `profile_${userId}_${sequence}`,
    userId,
    targetLanguage: normalizeLanguage(input.targetLanguage),
    explanationLanguage: normalizeLanguage(input.explanationLanguage),
    fallbackLanguage: input.fallbackLanguage ? normalizeLanguage(input.fallbackLanguage) : null,
    fallbackOptIn: input.fallbackOptIn ?? false,
    revision: 1,
    dailyTargetCount: input.dailyTargetCount ?? defaultDailyTargetCount,
    carryoverEnabled: input.carryoverEnabled ?? true,
    scheduledActivationOn: null,
    status,
  };
}

function normalizeTerm(term: string, language: string): string {
  const compact = term.trim().replace(/\s+/g, " ").normalize("NFC");
  try {
    return compact.toLocaleLowerCase(language);
  } catch {
    return compact.toLowerCase();
  }
}

function customSenseIdentity(term: string, meaning: string): string {
  const digest = createHash("sha256")
    .update(`${term}\0${meaning.trim().replace(/\s+/g, " ").normalize("NFC").toLowerCase()}`)
    .digest("hex")
    .slice(0, 24);
  return `custom:${term.slice(0, 180)}:${digest}`;
}

function normalizeLanguage(language: string): string {
  const normalized = language.trim().replace(/_/g, "-").toLowerCase();
  if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(normalized)) {
    throw new Error(`Invalid language tag: ${language}`);
  }
  return normalized;
}
