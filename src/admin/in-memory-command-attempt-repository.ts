import type {
  CommandAttemptInput,
  CommandAttemptRepository,
  RecentSenderRecord,
} from "./command-attempt-repository.js";

type StoredAttempt = Required<Omit<CommandAttemptInput, "username" | "firstName">> & {
  username: string | null;
  firstName: string | null;
};

export class InMemoryCommandAttemptRepository implements CommandAttemptRepository {
  private readonly attempts: StoredAttempt[] = [];

  async record(attempt: CommandAttemptInput): Promise<void> {
    this.attempts.push({
      telegramUserId: attempt.telegramUserId,
      username: attempt.username ?? null,
      firstName: attempt.firstName ?? null,
      command: attempt.command,
      outcome: attempt.outcome,
      occurredAt: attempt.occurredAt,
    });
  }

  async listRecentSenders(limit: number): Promise<RecentSenderRecord[]> {
    const byUser = new Map<string, { latest: StoredAttempt; count: number }>();
    for (const attempt of this.attempts) {
      const existing = byUser.get(attempt.telegramUserId);
      if (!existing) {
        byUser.set(attempt.telegramUserId, { latest: attempt, count: 1 });
        continue;
      }
      existing.count += 1;
      if (attempt.occurredAt.getTime() >= existing.latest.occurredAt.getTime()) {
        existing.latest = attempt;
      }
    }

    return [...byUser.values()]
      .sort((a, b) => b.latest.occurredAt.getTime() - a.latest.occurredAt.getTime())
      .slice(0, limit)
      .map(({ latest, count }) => ({
        telegramUserId: latest.telegramUserId,
        username: latest.username,
        firstName: latest.firstName,
        lastCommand: latest.command,
        lastOutcome: latest.outcome,
        attemptCount: count,
        lastOccurredAt: latest.occurredAt,
      }));
  }

  async pruneOlderThan(cutoff: Date): Promise<number> {
    const cutoffMs = cutoff.getTime();
    let removed = 0;
    for (let index = this.attempts.length - 1; index >= 0; index -= 1) {
      const attempt = this.attempts[index];
      if (attempt && attempt.occurredAt.getTime() < cutoffMs) {
        this.attempts.splice(index, 1);
        removed += 1;
      }
    }
    return removed;
  }
}
