import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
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

const pilotTargetLanguage = "de";
const pilotExplanationLanguage = "ko";

type PrismaUser = Awaited<ReturnType<PrismaClient["user"]["findUniqueOrThrow"]>>;
type PrismaSettings = Awaited<ReturnType<PrismaClient["userSettings"]["findUniqueOrThrow"]>>;
type PrismaLearningProfile = Awaited<ReturnType<PrismaClient["learningProfile"]["findFirstOrThrow"]>>;
type PrismaVocabularyItem = Awaited<ReturnType<PrismaClient["vocabularyItem"]["findFirstOrThrow"]>>;

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async ensureUserWithSettings(profile: TelegramProfile): Promise<EnsureUserResult> {
    const existing = await this.prisma.user.findUnique({
      where: { telegramUserId: profile.telegramUserId },
      include: {
        settings: true,
        learningProfiles: { where: { status: "active" }, take: 1 },
      },
    });

    if (existing) {
      const settings = existing.settings ?? (await this.createSettings(existing.id));
      if (existing.learningProfiles.length === 0) {
        await this.ensureLearningProfile(existing.id, {
          targetLanguage: pilotTargetLanguage,
          explanationLanguage: pilotExplanationLanguage,
          dailyTargetCount: settings.dailyTargetCount,
          carryoverEnabled: settings.carryoverEnabled,
        });
      }
      return { user: mapUser(existing), settings: mapSettings(settings), created: false };
    }

    const created = await this.prisma.user.create({
      data: {
        telegramUserId: profile.telegramUserId,
        timezone: defaultUserTimezone,
        status: "active",
        ...(profile.username ? { username: profile.username } : {}),
        ...(profile.firstName ? { firstName: profile.firstName } : {}),
        settings: {
          create: {
            dailyTargetCount: defaultDailyTargetCount,
            allowedWindowStart: defaultAllowedWindowStart,
            allowedWindowEnd: defaultAllowedWindowEnd,
            maxPingsPerDay: defaultMaxPingsPerDay,
            minPingIntervalMinutes: defaultMinPingIntervalMinutes,
            carryoverEnabled: true,
          },
        },
        learningProfiles: {
          create: {
            targetLanguage: pilotTargetLanguage,
            explanationLanguage: pilotExplanationLanguage,
            status: "active",
            dailyTargetCount: defaultDailyTargetCount,
            carryoverEnabled: true,
          },
        },
      },
      include: { settings: true },
    });

    if (!created.settings) {
      throw new Error(`User settings were not created for user ${created.id}.`);
    }
    return { user: mapUser(created), settings: mapSettings(created.settings), created: true };
  }

  async setUserStatus(userId: string, status: Extract<UserStatus, "active" | "paused">): Promise<UserRecord> {
    return mapUser(await this.prisma.user.update({ where: { id: userId }, data: { status } }));
  }

  async updateSettings(userId: string, input: UpdateUserSettingsInput): Promise<UserSettingsRecord> {
    const settings = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.userSettings.upsert({
        where: { userId },
        create: {
          userId,
          dailyTargetCount: input.dailyTargetCount ?? defaultDailyTargetCount,
          allowedWindowStart: input.allowedWindowStart ?? defaultAllowedWindowStart,
          allowedWindowEnd: input.allowedWindowEnd ?? defaultAllowedWindowEnd,
          maxPingsPerDay: input.maxPingsPerDay ?? defaultMaxPingsPerDay,
          minPingIntervalMinutes: defaultMinPingIntervalMinutes,
          carryoverEnabled: input.carryoverEnabled ?? true,
          ...(input.batchSizeOverride !== undefined ? { batchSizeOverride: input.batchSizeOverride } : {}),
          ...(input.reviewCount !== undefined ? { reviewCount: input.reviewCount } : {}),
        },
        update: {
          ...(input.dailyTargetCount !== undefined ? { dailyTargetCount: input.dailyTargetCount } : {}),
          ...(input.allowedWindowStart !== undefined ? { allowedWindowStart: input.allowedWindowStart } : {}),
          ...(input.allowedWindowEnd !== undefined ? { allowedWindowEnd: input.allowedWindowEnd } : {}),
          ...(input.maxPingsPerDay !== undefined ? { maxPingsPerDay: input.maxPingsPerDay } : {}),
          ...(input.carryoverEnabled !== undefined ? { carryoverEnabled: input.carryoverEnabled } : {}),
          ...(input.batchSizeOverride !== undefined ? { batchSizeOverride: input.batchSizeOverride } : {}),
          ...(input.reviewCount !== undefined ? { reviewCount: input.reviewCount } : {}),
        },
      });

      if (input.dailyTargetCount !== undefined || input.carryoverEnabled !== undefined) {
        await tx.learningProfile.updateMany({
          where: { userId, status: "active" },
          data: {
            ...(input.dailyTargetCount !== undefined ? { dailyTargetCount: input.dailyTargetCount } : {}),
            ...(input.carryoverEnabled !== undefined ? { carryoverEnabled: input.carryoverEnabled } : {}),
            revision: { increment: 1 },
          },
        });
      }
      return updated;
    });
    return mapSettings(settings);
  }

  async getActiveLearningProfile(userId: string): Promise<LearningProfileRecord | null> {
    const profile = await this.prisma.learningProfile.findFirst({
      where: { userId, status: "active" },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    });
    return profile ? mapLearningProfile(profile) : null;
  }

  async ensureLearningProfile(userId: string, input: LearningProfileInput): Promise<LearningProfileRecord> {
    const targetLanguage = normalizeLanguage(input.targetLanguage);
    const explanationLanguage = normalizeLanguage(input.explanationLanguage);
    const profile = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.learningProfile.findUnique({
        where: {
          userId_targetLanguage_explanationLanguage: { userId, targetLanguage, explanationLanguage },
        },
      });
      if (existing) {
        return existing;
      }
      const activeCount = await tx.learningProfile.count({ where: { userId, status: "active" } });
      return tx.learningProfile.create({
        data: {
          userId,
          targetLanguage,
          explanationLanguage,
          fallbackLanguage: input.fallbackLanguage ? normalizeLanguage(input.fallbackLanguage) : null,
          fallbackOptIn: input.fallbackOptIn ?? false,
          dailyTargetCount: input.dailyTargetCount ?? defaultDailyTargetCount,
          carryoverEnabled: input.carryoverEnabled ?? true,
          status: activeCount === 0 ? "active" : "paused",
        },
      });
    });
    return mapLearningProfile(profile);
  }

  async getLanguageState(userId: string): Promise<LearningProfileLanguageState> {
    const profiles = await this.prisma.learningProfile.findMany({
      where: {
        userId,
        OR: [{ status: "active" }, { scheduledActivationOn: { not: null } }],
      },
      orderBy: [{ scheduledActivationOn: "desc" }, { updatedAt: "desc" }],
    });
    const active = profiles.find((profile) => profile.status === "active");
    const scheduled = profiles.find((profile) => profile.scheduledActivationOn !== null && profile.status !== "active");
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
            effectiveDate: scheduled.scheduledActivationOn.toISOString().slice(0, 10) as LocalDate,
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
    const targetLanguage = normalizeLanguage(input.targetLanguage);
    const explanationLanguage = normalizeLanguage(input.explanationLanguage);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${input.userId} FOR UPDATE`;
      let profile = await tx.learningProfile.findUnique({
        where: {
          userId_targetLanguage_explanationLanguage: {
            userId: input.userId,
            targetLanguage,
            explanationLanguage,
          },
        },
      });
      if (!profile) {
        const active = await tx.learningProfile.findFirst({ where: { userId: input.userId, status: "active" } });
        profile = await tx.learningProfile.create({
          data: {
            userId: input.userId,
            targetLanguage,
            explanationLanguage,
            dailyTargetCount: active?.dailyTargetCount ?? defaultDailyTargetCount,
            carryoverEnabled: active?.carryoverEnabled ?? true,
            status: "paused",
          },
        });
      }
      await tx.learningProfile.updateMany({
        where: {
          userId: input.userId,
          status: "paused",
          scheduledActivationOn: { not: null },
          id: { not: profile.id },
        },
        data: { scheduledActivationOn: null },
      });
      if (profile.status !== "active") {
        await tx.learningProfile.update({
          where: { id: profile.id },
          data: {
            scheduledActivationOn: localDateToDbDate(input.effectiveDate),
            revision: { increment: 1 },
          },
        });
      }
    });
    return this.getLanguageState(input.userId);
  }

  async setEnglishFallback(input: { userId: string; enabled: boolean }): Promise<LearningProfileLanguageState> {
    const updated = await this.prisma.learningProfile.updateMany({
      where: { userId: input.userId, status: "active" },
      data: {
        fallbackOptIn: input.enabled,
        fallbackLanguage: input.enabled ? "en" : null,
        revision: { increment: 1 },
      },
    });
    if (updated.count !== 1) {
      throw new Error(`No active learning profile for user ${input.userId}.`);
    }
    return this.getLanguageState(input.userId);
  }

  async activateScheduledLearningProfile(userId: string, learningDate: LocalDate): Promise<LearningProfileRecord | null> {
    const activated = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
      const due = await tx.learningProfile.findFirst({
        where: {
          userId,
          status: "paused",
          scheduledActivationOn: { lte: localDateToDbDate(learningDate) },
        },
        orderBy: [{ scheduledActivationOn: "desc" }, { updatedAt: "desc" }],
      });
      if (!due) {
        return tx.learningProfile.findFirst({ where: { userId, status: "active" } });
      }
      await tx.learningProfile.updateMany({
        where: { userId, status: "active" },
        data: { status: "paused" },
      });
      const active = await tx.learningProfile.update({
        where: { id: due.id },
        data: {
          status: "active",
          scheduledActivationOn: null,
          revision: { increment: 1 },
        },
      });
      await tx.exposureBatch.updateMany({
        where: {
          userId,
          status: "scheduled",
          learningDate: { gte: localDateToDbDate(learningDate) },
          learningProfileId: { not: due.id },
        },
        data: { status: "skipped", lastError: "profile_changed" },
      });
      return active;
    });
    return activated ? mapLearningProfile(activated) : null;
  }

  async getTodaySummary(userId: string, learningDate: LocalDate): Promise<TodaySummary> {
    const activeProfile = await this.getActiveLearningProfile(userId);
    const [user, settings, dailyState, activeVocabularyCount] = await this.prisma.$transaction([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId } }),
      this.prisma.userSettings.findUnique({ where: { userId } }),
      activeProfile
        ? this.prisma.dailyLearningState.findUnique({
            where: {
              learningProfileId_learningDate: {
                learningProfileId: activeProfile.id,
                learningDate: localDateToDbDate(learningDate),
              },
            },
          })
        : this.prisma.dailyLearningState.findUnique({
            where: { userId_learningDate: { userId, learningDate: localDateToDbDate(learningDate) } },
          }),
      this.prisma.vocabularyItem.count({
        where: {
          userId,
          status: "active",
          ...(activeProfile ? { learningProfileId: activeProfile.id } : {}),
        },
      }),
    ]);

    return {
      learningDate,
      targetCount: dailyState?.targetCount ?? activeProfile?.dailyTargetCount ?? settings?.dailyTargetCount ?? defaultDailyTargetCount,
      activeVocabularyCount,
      exposedCount: dailyState?.exposedCount ?? 0,
      reviewedCount: dailyState?.reviewedCount ?? 0,
      carryoverCount: dailyState?.carryoverCount ?? 0,
      backlogCount: dailyState?.backlogCount ?? 0,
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

  private createSettings(userId: string): Promise<PrismaSettings> {
    return this.prisma.userSettings.create({
      data: {
        userId,
        dailyTargetCount: defaultDailyTargetCount,
        allowedWindowStart: defaultAllowedWindowStart,
        allowedWindowEnd: defaultAllowedWindowEnd,
        maxPingsPerDay: defaultMaxPingsPerDay,
        minPingIntervalMinutes: defaultMinPingIntervalMinutes,
        carryoverEnabled: true,
      },
    });
  }
}

export class PrismaVocabularyRepository implements VocabularyRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async addVocabulary(input: AddVocabularyInput): Promise<AddVocabularyResult> {
    const profile = await this.resolveProfile(input.userId, input.learningProfileId);
    if (input.corpus) {
      if (!input.corpus.selectedGlossId) {
        throw new Error("Corpus vocabulary requires an explicitly selected gloss.");
      }
      const sense = await this.prisma.corpusSense.findFirst({
        where: {
          id: input.corpus.senseId,
          lexeme: { releaseId: input.corpus.releaseId },
          glosses: { some: { id: input.corpus.selectedGlossId } },
        },
        select: { id: true },
      });
      if (!sense) {
        throw new Error("Corpus release, sense, and selected gloss do not belong to the same immutable hierarchy.");
      }
    }
    const normalizedTerm = normalizeTerm(input.term, profile.targetLanguage);
    const identityKey =
      input.customSenseKey ??
      (input.corpus
        ? `corpus:${input.corpus.releaseId}:${input.corpus.senseId}:${input.corpus.selectedGlossId ?? "-"}`
        : customSenseIdentity(normalizedTerm, input.meaning));

    try {
      const item = await this.prisma.vocabularyItem.create({
        data: {
          userId: input.userId,
          learningProfileId: profile.id,
          term: input.term.trim().normalize("NFC"),
          normalizedTerm,
          meaning: input.meaning.trim().normalize("NFC"),
          meaningLanguage: normalizeLanguage(input.meaningLanguage ?? profile.explanationLanguage),
          ...(input.article ? { article: input.article.trim().normalize("NFC").slice(0, 16) } : {}),
          ...(input.exampleText ? { exampleText: input.exampleText.trim().normalize("NFC") } : {}),
          ...(input.exampleLanguage
            ? { exampleLanguage: normalizeLanguage(input.exampleLanguage) }
            : input.exampleText
              ? { exampleLanguage: normalizeLanguage(profile.targetLanguage) }
              : {}),
          sourceType: input.corpus ? "corpus" : "manual",
          identityType: input.corpus ? "corpus_sense" : "custom_sense",
          identityKey,
          ...(input.corpus
            ? {
                corpusReleaseId: input.corpus.releaseId,
                corpusSenseId: input.corpus.senseId,
                ...(input.corpus.selectedGlossId ? { selectedGlossId: input.corpus.selectedGlossId } : {}),
              }
            : {}),
          status: "active",
        },
      });
      return { status: "created", item: mapVocabularyItem(item) };
    } catch (error) {
      if (!isUniqueConstraintError(error)) {
        throw error;
      }
      const existing = await this.prisma.vocabularyItem.findUniqueOrThrow({
        where: {
          learningProfileId_identityKey: {
            learningProfileId: profile.id,
            identityKey,
          },
        },
      });
      if (existing.status === "archived") {
        const reactivated = await this.prisma.vocabularyItem.update({
          where: { id: existing.id },
          data: {
            term: input.term.trim().normalize("NFC"),
            normalizedTerm,
            meaning: input.meaning.trim().normalize("NFC"),
            meaningLanguage: normalizeLanguage(input.meaningLanguage ?? profile.explanationLanguage),
            ...(input.article !== undefined
              ? { article: input.article ? input.article.trim().normalize("NFC").slice(0, 16) : null }
              : {}),
            ...(input.exampleText !== undefined
              ? { exampleText: input.exampleText ? input.exampleText.trim().normalize("NFC") : null }
              : {}),
            ...(input.exampleLanguage !== undefined
              ? { exampleLanguage: input.exampleLanguage ? normalizeLanguage(input.exampleLanguage) : null }
              : {}),
            status: "active",
          },
        });
        return { status: "reactivated", item: mapVocabularyItem(reactivated) };
      }
      return { status: "duplicate", item: mapVocabularyItem(existing) };
    }
  }

  async archiveVocabulary(input: { userId: string; term: string; learningProfileId?: string }): Promise<ArchiveVocabularyResult> {
    const profile = await this.resolveProfile(input.userId, input.learningProfileId);
    const existing = await this.prisma.vocabularyItem.findFirst({
      where: {
        userId: input.userId,
        learningProfileId: profile.id,
        normalizedTerm: normalizeTerm(input.term, profile.targetLanguage),
        status: "active",
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    if (!existing) {
      return { status: "not_found" };
    }
    return {
      status: "archived",
      item: mapVocabularyItem(
        await this.prisma.vocabularyItem.update({ where: { id: existing.id }, data: { status: "archived" } }),
      ),
    };
  }

  async listActiveVocabulary(userId: string, limit: number, learningProfileId?: string): Promise<VocabularyItemRecord[]> {
    const profile = await this.resolveProfile(userId, learningProfileId);
    const items = await this.prisma.vocabularyItem.findMany({
      where: { userId, learningProfileId: profile.id, status: "active" },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: limit,
    });
    return items.map(mapVocabularyItem);
  }

  private async resolveProfile(userId: string, learningProfileId?: string): Promise<PrismaLearningProfile> {
    const profile = learningProfileId
      ? await this.prisma.learningProfile.findFirst({ where: { id: learningProfileId, userId } })
      : await this.prisma.learningProfile.findFirst({ where: { userId, status: "active" } });
    if (!profile) {
      throw new Error(`No active learning profile for user ${userId}.`);
    }
    return profile;
  }
}

function mapUser(user: PrismaUser): UserRecord {
  return {
    id: user.id,
    telegramUserId: user.telegramUserId,
    uiLanguage: user.uiLanguage,
    timezone: user.timezone,
    status: user.status,
    ...(user.username ? { username: user.username } : {}),
    ...(user.firstName ? { firstName: user.firstName } : {}),
  };
}

function mapSettings(settings: PrismaSettings): UserSettingsRecord {
  return {
    userId: settings.userId,
    dailyTargetCount: settings.dailyTargetCount,
    allowedWindowStart: settings.allowedWindowStart as UserSettingsRecord["allowedWindowStart"],
    allowedWindowEnd: settings.allowedWindowEnd as UserSettingsRecord["allowedWindowEnd"],
    maxPingsPerDay: settings.maxPingsPerDay,
    minPingIntervalMinutes: settings.minPingIntervalMinutes,
    carryoverEnabled: settings.carryoverEnabled,
    batchSizeOverride: settings.batchSizeOverride,
    reviewCount: settings.reviewCount,
  };
}

function mapLearningProfile(profile: PrismaLearningProfile): LearningProfileRecord {
  return {
    id: profile.id,
    userId: profile.userId,
    targetLanguage: profile.targetLanguage,
    explanationLanguage: profile.explanationLanguage,
    fallbackLanguage: profile.fallbackLanguage,
    fallbackOptIn: profile.fallbackOptIn,
    revision: profile.revision,
    dailyTargetCount: profile.dailyTargetCount,
    carryoverEnabled: profile.carryoverEnabled,
    scheduledActivationOn: profile.scheduledActivationOn
      ? (profile.scheduledActivationOn.toISOString().slice(0, 10) as LocalDate)
      : null,
    status: profile.status,
  };
}

function mapVocabularyItem(item: PrismaVocabularyItem): VocabularyItemRecord {
  return {
    id: item.id,
    userId: item.userId,
    learningProfileId: item.learningProfileId,
    term: item.term,
    normalizedTerm: item.normalizedTerm,
    meaning: item.meaning,
    meaningLanguage: item.meaningLanguage,
    article: item.article,
    exampleText: item.exampleText,
    exampleLanguage: item.exampleLanguage,
    sourceType: item.sourceType,
    identityType: item.identityType,
    identityKey: item.identityKey,
    corpusReleaseId: item.corpusReleaseId,
    corpusSenseId: item.corpusSenseId,
    selectedGlossId: item.selectedGlossId,
    status: item.status,
  };
}

function normalizeTerm(term: string, language: string): string {
  const compact = term.trim().replace(/\s+/g, " ").normalize("NFC");
  try {
    return compact.toLocaleLowerCase(language === "und" ? "en-US" : language);
  } catch {
    return compact.toLowerCase();
  }
}

function customSenseIdentity(normalizedTerm: string, meaning: string): string {
  const normalizedMeaning = meaning.trim().replace(/\s+/g, " ").normalize("NFC").toLowerCase();
  const digest = createHash("sha256").update(`${normalizedTerm}\0${normalizedMeaning}`).digest("hex").slice(0, 24);
  return `custom:${normalizedTerm.slice(0, 180)}:${digest}`;
}

function normalizeLanguage(language: string): string {
  const normalized = language.trim().replace(/_/g, "-").toLowerCase();
  if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(normalized)) {
    throw new Error(`Invalid language tag: ${language}`);
  }
  return normalized;
}

function localDateToDbDate(date: LocalDate): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

function isUniqueConstraintError(error: unknown): error is Prisma.PrismaClientKnownRequestError {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
