import type { PrismaClient } from "@prisma/client";
import type { AllowedTelegramUserRecord, AllowlistRepository } from "./allowlist-repository.js";

export class PrismaAllowlistRepository implements AllowlistRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listAllowedUsers(): Promise<AllowedTelegramUserRecord[]> {
    const rows = await this.prisma.allowedTelegramUser.findMany({
      orderBy: [{ createdAt: "asc" }, { telegramUserId: "asc" }],
      select: {
        telegramUserId: true,
        note: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return rows.map((row) => ({
      telegramUserId: row.telegramUserId,
      note: row.note,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));
  }

  async addAllowedUser(telegramUserId: string, note?: string): Promise<AllowedTelegramUserRecord> {
    const row = await this.prisma.allowedTelegramUser.upsert({
      where: { telegramUserId },
      update: { ...(note !== undefined ? { note } : {}) },
      create: {
        telegramUserId,
        ...(note !== undefined ? { note } : {}),
      },
      select: {
        telegramUserId: true,
        note: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return {
      telegramUserId: row.telegramUserId,
      note: row.note,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  async removeAllowedUser(telegramUserId: string): Promise<boolean> {
    const result = await this.prisma.allowedTelegramUser.deleteMany({
      where: { telegramUserId },
    });
    return result.count > 0;
  }

  async listAllowedTelegramUserIds(): Promise<string[]> {
    const rows = await this.prisma.allowedTelegramUser.findMany({
      orderBy: [{ createdAt: "asc" }, { telegramUserId: "asc" }],
      select: { telegramUserId: true },
    });
    return rows.map((row) => row.telegramUserId);
  }
}
