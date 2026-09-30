import type { AllowedTelegramUserRecord, AllowlistRepository } from "./allowlist-repository.js";

export class InMemoryAllowlistRepository implements AllowlistRepository {
  private readonly rows = new Map<string, AllowedTelegramUserRecord>();

  constructor(private readonly now: () => Date = () => new Date()) {}

  async listAllowedUsers(): Promise<AllowedTelegramUserRecord[]> {
    return [...this.rows.values()].sort((a, b) => {
      const byCreated = a.createdAt.getTime() - b.createdAt.getTime();
      if (byCreated !== 0) {
        return byCreated;
      }
      return a.telegramUserId.localeCompare(b.telegramUserId);
    });
  }

  async addAllowedUser(telegramUserId: string, note?: string): Promise<AllowedTelegramUserRecord> {
    const existing = this.rows.get(telegramUserId);
    const timestamp = this.now();
    if (existing) {
      const updated: AllowedTelegramUserRecord = {
        ...existing,
        ...(note !== undefined ? { note } : {}),
        updatedAt: timestamp,
      };
      this.rows.set(telegramUserId, updated);
      return updated;
    }
    const created: AllowedTelegramUserRecord = {
      telegramUserId,
      note: note ?? null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.rows.set(telegramUserId, created);
    return created;
  }

  async removeAllowedUser(telegramUserId: string): Promise<boolean> {
    return this.rows.delete(telegramUserId);
  }

  async listAllowedTelegramUserIds(): Promise<string[]> {
    return (await this.listAllowedUsers()).map((row) => row.telegramUserId);
  }
}
