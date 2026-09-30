import { randomBytes } from "node:crypto";
import type {
  AdminUserRecord,
  AdminUserRepository,
  AdminUserSummary,
} from "./admin-user-repository.js";

export class InMemoryAdminUserRepository implements AdminUserRepository {
  private readonly rows = new Map<string, AdminUserRecord>();

  constructor(
    private readonly now: () => Date = () => new Date(),
    private readonly randomId: () => string = () => randomBytes(16).toString("hex"),
  ) {}

  async findByUsername(username: string): Promise<AdminUserRecord | null> {
    return this.rows.get(username) ?? null;
  }

  async create(username: string, passwordHash: string): Promise<AdminUserSummary> {
    if (this.rows.has(username)) {
      throw new Error(`Admin account already exists: ${username}`);
    }
    const timestamp = this.now();
    const record: AdminUserRecord = {
      id: this.randomId(),
      username,
      passwordHash,
      lastLoginAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.rows.set(username, record);
    return { id: record.id, username, lastLoginAt: null, createdAt: record.createdAt };
  }

  async updatePassword(username: string, passwordHash: string): Promise<boolean> {
    const existing = this.rows.get(username);
    if (!existing) {
      return false;
    }
    this.rows.set(username, { ...existing, passwordHash, updatedAt: this.now() });
    return true;
  }

  async recordLogin(username: string, at: Date): Promise<void> {
    const existing = this.rows.get(username);
    if (existing) {
      this.rows.set(username, { ...existing, lastLoginAt: at, updatedAt: this.now() });
    }
  }

  async list(): Promise<AdminUserSummary[]> {
    return [...this.rows.values()]
      .sort((a, b) => {
        const byCreated = a.createdAt.getTime() - b.createdAt.getTime();
        if (byCreated !== 0) {
          return byCreated;
        }
        return a.username.localeCompare(b.username);
      })
      .map((row) => ({
        id: row.id,
        username: row.username,
        lastLoginAt: row.lastLoginAt,
        createdAt: row.createdAt,
      }));
  }

  async delete(username: string): Promise<boolean> {
    return this.rows.delete(username);
  }

  async count(): Promise<number> {
    return this.rows.size;
  }
}
