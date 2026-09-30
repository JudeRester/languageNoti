import type { PrismaClient } from "@prisma/client";
import type {
  CommandAttemptInput,
  CommandAttemptRepository,
  RecentSenderRecord,
} from "./command-attempt-repository.js";

export class PrismaCommandAttemptRepository implements CommandAttemptRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async record(attempt: CommandAttemptInput): Promise<void> {
    await this.prisma.telegramCommandAttempt.create({
      data: {
        telegramUserId: attempt.telegramUserId,
        username: attempt.username ?? null,
        firstName: attempt.firstName ?? null,
        command: attempt.command,
        outcome: attempt.outcome,
        occurredAt: attempt.occurredAt,
      },
    });
  }

  async listRecentSenders(limit: number): Promise<RecentSenderRecord[]> {
    // Aggregate per distinct sender: total attempts and the latest attempt time.
    const groups = await this.prisma.telegramCommandAttempt.groupBy({
      by: ["telegramUserId"],
      _count: { _all: true },
      _max: { occurredAt: true },
      orderBy: { _max: { occurredAt: "desc" } },
      take: limit,
    });

    const records: RecentSenderRecord[] = [];
    for (const group of groups) {
      // The most recent row supplies the display fields, last command, and outcome.
      const latest = await this.prisma.telegramCommandAttempt.findFirst({
        where: { telegramUserId: group.telegramUserId },
        orderBy: { occurredAt: "desc" },
        select: {
          username: true,
          firstName: true,
          command: true,
          outcome: true,
          occurredAt: true,
        },
      });
      if (!latest) {
        continue;
      }
      records.push({
        telegramUserId: group.telegramUserId,
        username: latest.username,
        firstName: latest.firstName,
        lastCommand: latest.command,
        lastOutcome: latest.outcome,
        attemptCount: group._count._all,
        lastOccurredAt: latest.occurredAt,
      });
    }
    return records;
  }

  async pruneOlderThan(cutoff: Date): Promise<number> {
    const result = await this.prisma.telegramCommandAttempt.deleteMany({
      where: { occurredAt: { lt: cutoff } },
    });
    return result.count;
  }
}
