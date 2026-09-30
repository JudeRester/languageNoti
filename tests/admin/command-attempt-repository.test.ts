import { describe, expect, it } from "vitest";
import { InMemoryCommandAttemptRepository } from "../../src/admin/in-memory-command-attempt-repository.js";

function at(ms: number): Date {
  return new Date(ms);
}

describe("InMemoryCommandAttemptRepository", () => {
  it("records an attempt and lists it as a recent sender", async () => {
    const repo = new InMemoryCommandAttemptRepository();
    await repo.record({
      telegramUserId: "111",
      username: "operator",
      firstName: "Op",
      command: "/help",
      outcome: "allowed",
      occurredAt: at(1000),
    });

    const senders = await repo.listRecentSenders(10);
    expect(senders).toHaveLength(1);
    expect(senders[0]).toMatchObject({
      telegramUserId: "111",
      username: "operator",
      firstName: "Op",
      lastCommand: "/help",
      lastOutcome: "allowed",
      attemptCount: 1,
    });
    expect(senders[0]?.lastOccurredAt.getTime()).toBe(1000);
  });

  it("listRecentSenders aggregates per user, counts attempts, and orders most-recent-first", async () => {
    const repo = new InMemoryCommandAttemptRepository();
    // User A: two attempts, latest at 3000.
    await repo.record({ telegramUserId: "A", command: "/start", outcome: "allowed", occurredAt: at(1000) });
    await repo.record({ telegramUserId: "A", username: "alpha", command: "/list", outcome: "allowed", occurredAt: at(3000) });
    // User B: one attempt at 2000, refused.
    await repo.record({ telegramUserId: "B", command: "/help", outcome: "refused", occurredAt: at(2000) });

    const senders = await repo.listRecentSenders(10);
    expect(senders.map((s) => s.telegramUserId)).toEqual(["A", "B"]);

    const userA = senders[0];
    expect(userA?.attemptCount).toBe(2);
    expect(userA?.lastCommand).toBe("/list");
    expect(userA?.username).toBe("alpha");
    expect(userA?.lastOccurredAt.getTime()).toBe(3000);

    const userB = senders[1];
    expect(userB?.attemptCount).toBe(1);
    expect(userB?.lastOutcome).toBe("refused");
  });

  it("respects the limit on distinct senders", async () => {
    const repo = new InMemoryCommandAttemptRepository();
    await repo.record({ telegramUserId: "A", command: "/help", outcome: "allowed", occurredAt: at(1000) });
    await repo.record({ telegramUserId: "B", command: "/help", outcome: "allowed", occurredAt: at(2000) });
    await repo.record({ telegramUserId: "C", command: "/help", outcome: "allowed", occurredAt: at(3000) });

    const senders = await repo.listRecentSenders(2);
    expect(senders.map((s) => s.telegramUserId)).toEqual(["C", "B"]);
  });

  it("pruneOlderThan removes rows older than the cutoff and returns the deleted count", async () => {
    const repo = new InMemoryCommandAttemptRepository();
    await repo.record({ telegramUserId: "A", command: "/help", outcome: "allowed", occurredAt: at(1000) });
    await repo.record({ telegramUserId: "A", command: "/help", outcome: "allowed", occurredAt: at(5000) });

    const removed = await repo.pruneOlderThan(at(3000));
    expect(removed).toBe(1);

    const senders = await repo.listRecentSenders(10);
    expect(senders[0]?.attemptCount).toBe(1);
    expect(senders[0]?.lastOccurredAt.getTime()).toBe(5000);
  });
});
