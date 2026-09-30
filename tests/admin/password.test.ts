import { describe, expect, it } from "vitest";
import {
  assertPasswordStrength,
  DECOY_HASH,
  hashPassword,
  MIN_PASSWORD_LENGTH,
  parseStoredHash,
  verifyPassword,
  WeakPasswordError,
} from "../../src/admin/password.js";

describe("password hashing", () => {
  it("round-trips: a hashed password verifies against itself", () => {
    const stored = hashPassword("correct horse battery staple");
    expect(verifyPassword("correct horse battery staple", stored)).toBe(true);
  });

  it("rejects a wrong password", () => {
    const stored = hashPassword("correct horse battery staple");
    expect(verifyPassword("Correct horse battery staple", stored)).toBe(false);
    expect(verifyPassword("totally different value", stored)).toBe(false);
  });

  it("produces the self-describing scrypt$N$r$p$salt$hash format", () => {
    const stored = hashPassword("a-strong-enough-password");
    expect(stored.startsWith("scrypt$16384$8$1$")).toBe(true);
    const parts = stored.split("$");
    expect(parts).toHaveLength(6);
    expect(parts[0]).toBe("scrypt");
    // Salt is 16 bytes -> 32 hex chars; key is 64 bytes -> 128 hex chars.
    expect(parts[4]).toMatch(/^[0-9a-f]{32}$/);
    expect(parts[5]).toMatch(/^[0-9a-f]{128}$/);
  });

  it("uses a fresh random salt so two hashes of the same password differ", () => {
    const a = hashPassword("a-strong-enough-password");
    const b = hashPassword("a-strong-enough-password");
    expect(a).not.toBe(b);
    expect(verifyPassword("a-strong-enough-password", a)).toBe(true);
    expect(verifyPassword("a-strong-enough-password", b)).toBe(true);
  });

  it("parses a valid stored hash and rejects malformed ones", () => {
    const stored = hashPassword("a-strong-enough-password");
    const parsed = parseStoredHash(stored);
    expect(parsed).not.toBeNull();
    expect(parsed?.n).toBe(16384);
    expect(parsed?.r).toBe(8);
    expect(parsed?.p).toBe(1);
    expect(parsed?.salt.length).toBe(16);
    expect(parsed?.hash.length).toBe(64);

    expect(parseStoredHash("not-a-hash")).toBeNull();
    expect(parseStoredHash("bcrypt$16384$8$1$aa$bb")).toBeNull();
    expect(parseStoredHash("scrypt$0$8$1$aa$bb")).toBeNull();
    expect(parseStoredHash("scrypt$16384$8$1$$")).toBeNull();
    expect(parseStoredHash("scrypt$16384$8$1$zz$hh")).toBeNull();
  });

  it("verifyPassword returns false for a malformed stored hash without throwing", () => {
    expect(verifyPassword("anything", "garbage")).toBe(false);
  });

  it("enforces the minimum password length on create", () => {
    const short = "x".repeat(MIN_PASSWORD_LENGTH - 1);
    expect(() => assertPasswordStrength(short)).toThrow(WeakPasswordError);
    expect(() => hashPassword(short)).toThrow(WeakPasswordError);
    // Exactly at the boundary is accepted.
    expect(() => assertPasswordStrength("y".repeat(MIN_PASSWORD_LENGTH))).not.toThrow();
  });

  it("exposes a usable decoy hash that never matches a real password by accident", () => {
    expect(parseStoredHash(DECOY_HASH)).not.toBeNull();
    expect(verifyPassword("some-user-password", DECOY_HASH)).toBe(false);
  });
});
