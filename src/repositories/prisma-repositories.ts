import type { PrismaClient } from "@prisma/client";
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
import type { EnsureUserResult, UpdateUserSettingsInput, UserRepository } from "./user-repository.js";
import type { AddVocabularyResult, ArchiveVocabularyResult, VocabularyRepository } from "./vocabulary-repository.js";

type PrismaUser = Awaited<ReturnType<PrismaClient["user"]["findUniqueOrThrow"]>>;
type PrismaSettings = Awaited<ReturnType<PrismaClient["userSettings"]["findUniqueOrThrow"]>>;
type PrismaVocabularyItem = Awaited<ReturnType<PrismaClient["vocabularyItem"]["findFirstOrThrow"]>>;

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async ensureUserWithSettings(profile: TelegramProfile): Promise<EnsureUserResult> {
    const existing = await this.prisma.user.findUnique({
      where: { telegramUserId: profile.telegramUserId },
      include: { settings: true },
    });

    if (existing) {
      const settings = existing.settings ?? (await this.createSettings(existing.id));
      return {
        user: mapUser(existing),
        settings: mapSettings(settings),
        created: false,
      };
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
      },
      include: { settings: true },
    });

    if (!created.settings) {
      throw new Error(`User settings were not created for user ${created.id}.`);
    }

    return {
      user: mapUser(created),
      settings: mapSettings(created.settings),
      created: true,
    };
  }

  async setUserStatus(userId: string, status: Extract<UserStatus, "active" | "paused">): Promise<UserRecord> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { status },
    });
    return mapUser(user);
  }

  async updateSettings(userId: string, input: UpdateUserSettingsInput): Promise<UserSettingsRecord> {
    const updateData = {
      ...(input.dailyTargetCount !== undefined ? { dailyTargetCount: input.dailyTargetCount } : {}),
      ...(input.allowedWindowStart !== undefined ? { allowedWindowStart: input.allowedWindowStart } : {}),
      ...(input.allowedWindowEnd !== undefined ? { allowedWindowEnd: input.allowedWindowEnd } : {}),
      ...(input.maxPingsPerDay !== undefined ? { maxPingsPerDay: input.maxPingsPerDay } : {}),
    };

    const settings = await this.prisma.userSettings.upsert({
      where: { userId },
      create: {
        userId,
        dailyTargetCount: input.dailyTargetCount ?? defaultDailyTargetCount,
        allowedWindowStart: input.allowedWindowStart ?? defaultAllowedWindowStart,
        allowedWindowEnd: input.allowedWindowEnd ?? defaultAllowedWindowEnd,
        maxPingsPerDay: input.maxPingsPerDay ?? defaultMaxPingsPerDay,
        minPingIntervalMinutes: defaultMinPingIntervalMinutes,
        carryoverEnabled: true,
      },
      update: updateData,
    });
    return mapSettings(settings);
  }

  async getTodaySummary(userId: string, learningDate: LocalDate): Promise<TodaySummary> {
    const [user, settings, dailyState, activeVocabularyCount] = await this.prisma.$transaction([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId } }),
      this.prisma.userSettings.findUnique({ where: { userId } }),
      this.prisma.dailyLearningState.findUnique({
        where: {
          userId_learningDate: {
            userId,
            learningDate: localDateToDbDate(learningDate),
          },
        },
      }),
      this.prisma.vocabularyItem.count({
        where: {
          userId,
          status: "active",
        },
      }),
    ]);

    return {
      learningDate,
      targetCount: dailyState?.targetCount ?? settings?.dailyTargetCount ?? defaultDailyTargetCount,
      activeVocabularyCount,
      exposedCount: dailyState?.exposedCount ?? 0,
      reviewedCount: dailyState?.reviewedCount ?? 0,
      carryoverCount: dailyState?.carryoverCount ?? 0,
      backlogCount: dailyState?.backlogCount ?? 0,
      userStatus: user.status,
    };
  }

  private async createSettings(userId: string): Promise<PrismaSettings> {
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

  async addVocabulary(input: { userId: string; term: string; meaning: string }): Promise<AddVocabularyResult> {
    const normalizedTerm = normalizeTerm(input.term);

    try {
      const item = await this.prisma.vocabularyItem.create({
        data: {
          userId: input.userId,
          term: input.term.trim(),
          normalizedTerm,
          meaning: input.meaning.trim(),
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
          userId_normalizedTerm: {
            userId: input.userId,
            normalizedTerm,
          },
        },
      });
      if (existing.status === "archived") {
        const reactivated = await this.prisma.vocabularyItem.update({
          where: { id: existing.id },
          data: {
            term: input.term.trim(),
            meaning: input.meaning.trim(),
            status: "active",
          },
        });
        return { status: "reactivated", item: mapVocabularyItem(reactivated) };
      }
      return { status: "duplicate", item: mapVocabularyItem(existing) };
    }
  }

  async archiveVocabulary(input: { userId: string; term: string }): Promise<ArchiveVocabularyResult> {
    const normalizedTerm = normalizeTerm(input.term);
    const existing = await this.prisma.vocabularyItem.findUnique({
      where: {
        userId_normalizedTerm: {
          userId: input.userId,
          normalizedTerm,
        },
      },
    });

    if (!existing || existing.status !== "active") {
      return { status: "not_found" };
    }

    const archived = await this.prisma.vocabularyItem.update({
      where: { id: existing.id },
      data: { status: "archived" },
    });
    return { status: "archived", item: mapVocabularyItem(archived) };
  }

  async listActiveVocabulary(userId: string, limit: number): Promise<VocabularyItemRecord[]> {
    const items = await this.prisma.vocabularyItem.findMany({
      where: {
        userId,
        status: "active",
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: limit,
    });
    return items.map(mapVocabularyItem);
  }
}

function mapUser(user: PrismaUser): UserRecord {
  return {
    id: user.id,
    telegramUserId: user.telegramUserId,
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
  };
}

function mapVocabularyItem(item: PrismaVocabularyItem): VocabularyItemRecord {
  return {
    id: item.id,
    userId: item.userId,
    term: item.term,
    normalizedTerm: item.normalizedTerm,
    meaning: item.meaning,
    status: item.status,
  };
}

function normalizeTerm(term: string): string {
  return term.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}

function localDateToDbDate(date: LocalDate): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
