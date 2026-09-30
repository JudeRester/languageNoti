import { describe, expect, it } from "vitest";
import { InMemoryAdminUserRepository } from "../../src/admin/in-memory-admin-user-repository.js";

describe("InMemoryAdminUserRepository", () => {
  it("creates and finds an account, exposing the hash only via findByUsername", async () => {
    const repo = new InMemoryAdminUserRepository();
    await repo.create("admin", "scrypt$16384$8$1$aa$bb");

    const found = await repo.findByUsername("admin");
    expect(found?.username).toBe("admin");
    expect(found?.passwordHash).toBe("scrypt$16384$8$1$aa$bb");
    expect(found?.lastLoginAt).toBeNull();

    const list = await repo.list();
    expect(list).toHaveLength(1);
    // The list projection must not carry the hash.
    expect(Object.keys(list[0] ?? {})).not.toContain("passwordHash");
  });

  it("updates a password and records a login timestamp", async () => {
    const repo = new InMemoryAdminUserRepository();
    await repo.create("admin", "hash-1");
    expect(await repo.updatePassword("admin", "hash-2")).toBe(true);
    expect((await repo.findByUsername("admin"))?.passwordHash).toBe("hash-2");

    const at = new Date("2026-09-28T19:00:00.000Z");
    await repo.recordLogin("admin", at);
    expect((await repo.findByUsername("admin"))?.lastLoginAt?.toISOString()).toBe(at.toISOString());
  });

  it("reports whether an update/delete affected a row and counts accounts", async () => {
    const repo = new InMemoryAdminUserRepository();
    expect(await repo.updatePassword("ghost", "x")).toBe(false);
    expect(await repo.delete("ghost")).toBe(false);

    await repo.create("a", "ha");
    await repo.create("b", "hb");
    expect(await repo.count()).toBe(2);
    expect(await repo.delete("a")).toBe(true);
    expect(await repo.count()).toBe(1);
  });

  it("orders records deterministically by creation time then username", async () => {
    let clock = 1000;
    const repo = new InMemoryAdminUserRepository(() => new Date(clock));
    await repo.create("bravo", "h");
    clock = 2000;
    await repo.create("alpha", "h");
    expect((await repo.list()).map((u) => u.username)).toEqual(["bravo", "alpha"]);
  });
});
