import type { PrismaClient } from "@prisma/client";
import type {
  AdminUserRecord,
  AdminUserRepository,
  AdminUserSummary,
} from "./admin-user-repository.js";

export class PrismaAdminUserRepository implements AdminUserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByUsername(username: string): Promise<AdminUserRecord | null> {
    const row = await this.prisma.adminUser.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        passwordHash: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return row ?? null;
  }

  async create(username: string, passwordHash: string): Promise<AdminUserSummary> {
    const row = await this.prisma.adminUser.create({
      data: { username, passwordHash },
      select: { id: true, username: true, lastLoginAt: true, createdAt: true },
    });
    return row;
  }

  async updatePassword(username: string, passwordHash: string): Promise<boolean> {
    const result = await this.prisma.adminUser.updateMany({
      where: { username },
      data: { passwordHash },
    });
    return result.count > 0;
  }

  async recordLogin(username: string, at: Date): Promise<void> {
    await this.prisma.adminUser.updateMany({
      where: { username },
      data: { lastLoginAt: at },
    });
  }

  async list(): Promise<AdminUserSummary[]> {
    const rows = await this.prisma.adminUser.findMany({
      orderBy: [{ createdAt: "asc" }, { username: "asc" }],
      select: { id: true, username: true, lastLoginAt: true, createdAt: true },
    });
    return rows;
  }

  async delete(username: string): Promise<boolean> {
    const result = await this.prisma.adminUser.deleteMany({ where: { username } });
    return result.count > 0;
  }

  async count(): Promise<number> {
    return this.prisma.adminUser.count();
  }
}
