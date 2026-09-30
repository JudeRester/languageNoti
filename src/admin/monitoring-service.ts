import { execFile } from "node:child_process";
import type { PrismaClient } from "@prisma/client";

/**
 * Read-only monitoring for the admin page. Every method must avoid writes and
 * catch its own failures so a partial outage renders as "unknown" rather than
 * crashing the page. It reuses the preflight health-check approach (raw
 * information_schema / _prisma_migrations queries plus model counts).
 */

export type MigrationSummary = {
  tableExists: boolean;
  appliedCount: number;
  unresolvedCount: number;
};

export type BatchStatusCount = {
  status: string;
  count: number;
};

export type RecentBatch = {
  id: string;
  status: string;
  scheduledFor: Date | null;
  sentAt: Date | null;
  attemptCount: number;
  createdAt: Date | null;
};

export type SenderRisk = {
  stuckSending: number;
  retriedBatches: number;
};

export type MonitoringSnapshot = {
  databaseConnected: boolean;
  databaseError: string | null;
  migration: MigrationSummary;
  counts: {
    users: number | null;
    vocabularyItems: number | null;
    reviewSessions: number | null;
    reviewAnswers: number | null;
    exposureBatchesByStatus: BatchStatusCount[];
  };
  senderRisk: SenderRisk | null;
  recentBatches: RecentBatch[];
  effectiveAllowlistSize: number;
  botServiceStatus: string;
};

type CountRow = { count: bigint | number };
type MigrationRow = { applied_count: number; unresolved_count: number };
type StatusRow = { status: string; count: bigint | number };
type RecentBatchRow = {
  id: string;
  status: string;
  scheduled_for: Date | null;
  sent_at: Date | null;
  attempt_count: number;
  created_at: Date | null;
};

function toNumber(value: bigint | number): number {
  return typeof value === "bigint" ? Number(value) : value;
}

export type BotServiceStatusReader = () => Promise<string>;

/**
 * Best-effort systemd user service status. No user input reaches the command;
 * the unit name is a fixed literal. Any failure resolves to "unknown".
 */
export const readBotServiceStatus: BotServiceStatusReader = () =>
  new Promise<string>((resolve) => {
    execFile(
      "systemctl",
      ["--user", "is-active", "language-noti-bot.service"],
      { timeout: 3000 },
      (error, stdout) => {
        const value = stdout.trim();
        if (value.length > 0) {
          // systemctl exits non-zero for inactive/failed but still prints the state.
          resolve(value);
          return;
        }
        resolve(error ? "unknown" : "unknown");
      },
    );
  });

export type MonitoringServiceOptions = {
  prisma: PrismaClient;
  botServiceStatusReader?: BotServiceStatusReader;
};

export class MonitoringService {
  private readonly prisma: PrismaClient;
  private readonly botServiceStatusReader: BotServiceStatusReader;

  constructor(options: MonitoringServiceOptions) {
    this.prisma = options.prisma;
    this.botServiceStatusReader = options.botServiceStatusReader ?? readBotServiceStatus;
  }

  async snapshot(effectiveAllowlistSize: number): Promise<MonitoringSnapshot> {
    let databaseConnected = false;
    let databaseError: string | null = null;
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      databaseConnected = true;
    } catch (error) {
      databaseError = error instanceof Error ? error.message : String(error);
    }

    const migration = databaseConnected ? await this.migrationSummary() : { tableExists: false, appliedCount: 0, unresolvedCount: 0 };
    const counts = databaseConnected
      ? {
          users: await this.safeCount(() => this.prisma.user.count()),
          vocabularyItems: await this.safeCount(() => this.prisma.vocabularyItem.count()),
          reviewSessions: await this.safeCount(() => this.prisma.reviewSession.count()),
          reviewAnswers: await this.safeCount(() => this.prisma.reviewAnswer.count()),
          exposureBatchesByStatus: await this.batchStatusCounts(),
        }
      : {
          users: null,
          vocabularyItems: null,
          reviewSessions: null,
          reviewAnswers: null,
          exposureBatchesByStatus: [],
        };
    const senderRisk = databaseConnected ? await this.senderRisk() : null;
    const recentBatches = databaseConnected ? await this.recentBatches(10) : [];
    const botServiceStatus = await this.safeBotServiceStatus();

    return {
      databaseConnected,
      databaseError,
      migration,
      counts,
      senderRisk,
      recentBatches,
      effectiveAllowlistSize,
      botServiceStatus,
    };
  }

  private async safeCount(count: () => Promise<number>): Promise<number | null> {
    try {
      return await count();
    } catch {
      return null;
    }
  }

  private async migrationSummary(): Promise<MigrationSummary> {
    try {
      const tables = await this.prisma.$queryRaw<{ name: string }[]>`
        SELECT table_name AS name FROM information_schema.tables WHERE table_schema = 'public'
      `;
      const tableExists = tables.some((row) => row.name === "_prisma_migrations");
      if (!tableExists) {
        return { tableExists: false, appliedCount: 0, unresolvedCount: 0 };
      }
      const rows = await this.prisma.$queryRaw<MigrationRow[]>`
        SELECT
          COUNT(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)::int AS applied_count,
          COUNT(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL)::int AS unresolved_count
        FROM "_prisma_migrations"
      `;
      const summary = rows[0] ?? { applied_count: 0, unresolved_count: 0 };
      return {
        tableExists: true,
        appliedCount: summary.applied_count,
        unresolvedCount: summary.unresolved_count,
      };
    } catch {
      return { tableExists: false, appliedCount: 0, unresolvedCount: 0 };
    }
  }

  private async batchStatusCounts(): Promise<BatchStatusCount[]> {
    try {
      const rows = await this.prisma.$queryRaw<StatusRow[]>`
        SELECT status::text AS status, COUNT(*)::bigint AS count
        FROM exposure_batches
        GROUP BY status
        ORDER BY status
      `;
      return rows.map((row) => ({ status: row.status, count: toNumber(row.count) }));
    } catch {
      return [];
    }
  }

  private async senderRisk(): Promise<SenderRisk | null> {
    try {
      const stuck = await this.prisma.$queryRaw<CountRow[]>`
        SELECT COUNT(*)::bigint AS count FROM exposure_batches WHERE status = 'sending'
      `;
      const retried = await this.prisma.$queryRaw<CountRow[]>`
        SELECT COUNT(*)::bigint AS count FROM exposure_batches WHERE attempt_count > 1
      `;
      return {
        stuckSending: toNumber(stuck[0]?.count ?? 0),
        retriedBatches: toNumber(retried[0]?.count ?? 0),
      };
    } catch {
      return null;
    }
  }

  private async recentBatches(limit: number): Promise<RecentBatch[]> {
    try {
      const rows = await this.prisma.$queryRaw<RecentBatchRow[]>`
        SELECT id, status::text AS status, scheduled_for, sent_at, attempt_count, created_at
        FROM exposure_batches
        ORDER BY created_at DESC
        LIMIT ${limit}
      `;
      return rows.map((row) => ({
        id: row.id,
        status: row.status,
        scheduledFor: row.scheduled_for,
        sentAt: row.sent_at,
        attemptCount: row.attempt_count,
        createdAt: row.created_at,
      }));
    } catch {
      return [];
    }
  }

  private async safeBotServiceStatus(): Promise<string> {
    try {
      const value = await this.botServiceStatusReader();
      return value.length > 0 ? value : "unknown";
    } catch {
      return "unknown";
    }
  }
}
