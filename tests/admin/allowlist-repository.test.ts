import { describe, expect, it } from "vitest";
import { InMemoryAllowlistRepository } from "../../src/admin/in-memory-allowlist-repository.js";

describe("InMemoryAllowlistRepository", () => {
  it("adds a user and lists it with its stored ID", async () => {
    const repo = new InMemoryAllowlistRepository();
    await repo.addAllowedUser("111", "operator");

    const users = await repo.listAllowedUsers();
    expect(users).toHaveLength(1);
    expect(users[0]?.telegramUserId).toBe("111");
    expect(users[0]?.note).toBe("operator");
    expect(await repo.listAllowedTelegramUserIds()).toEqual(["111"]);
  });

  it("is idempotent — adding an existing ID does not throw or duplicate", async () => {
    const repo = new InMemoryAllowlistRepository();
    await repo.addAllowedUser("111");
    await repo.addAllowedUser("111", "updated note");

    const users = await repo.listAllowedUsers();
    expect(users).toHaveLength(1);
    expect(users[0]?.note).toBe("updated note");
  });

  it("removeAllowedUser reports whether a row was removed", async () => {
    const repo = new InMemoryAllowlistRepository();
    await repo.addAllowedUser("111");

    expect(await repo.removeAllowedUser("111")).toBe(true);
    expect(await repo.removeAllowedUser("111")).toBe(false);
    expect(await repo.listAllowedTelegramUserIds()).toEqual([]);
  });

  it("orders records deterministically by creation time then ID", async () => {
    let clock = 1000;
    const repo = new InMemoryAllowlistRepository(() => new Date(clock));
    await repo.addAllowedUser("222");
    clock = 2000;
    await repo.addAllowedUser("111");

    expect(await repo.listAllowedTelegramUserIds()).toEqual(["222", "111"]);
  });
});
