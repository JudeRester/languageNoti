import { describe, expect, it } from "vitest";
import { LoginRateLimiter } from "../../src/admin/login-rate-limiter.js";

describe("LoginRateLimiter", () => {
  it("triggers at the failure threshold within the window", () => {
    let now = 1_000_000;
    const limiter = new LoginRateLimiter({ maxFailures: 10, windowMs: 15 * 60 * 1000, now: () => now });
    const ip = "192.168.0.5";

    for (let i = 0; i < 9; i += 1) {
      limiter.recordFailure(ip);
      expect(limiter.isBlocked(ip)).toBe(false);
    }
    limiter.recordFailure(ip); // 10th
    expect(limiter.isBlocked(ip)).toBe(true);
  });

  it("resets the counter after a successful login clears the IP", () => {
    let now = 1_000_000;
    const limiter = new LoginRateLimiter({ maxFailures: 10, windowMs: 15 * 60 * 1000, now: () => now });
    const ip = "10.0.0.1";
    for (let i = 0; i < 10; i += 1) {
      limiter.recordFailure(ip);
    }
    expect(limiter.isBlocked(ip)).toBe(true);
    limiter.clear(ip);
    expect(limiter.isBlocked(ip)).toBe(false);
  });

  it("rolls off failures older than the window", () => {
    let now = 1_000_000;
    const limiter = new LoginRateLimiter({ maxFailures: 10, windowMs: 15 * 60 * 1000, now: () => now });
    const ip = "172.16.0.9";
    for (let i = 0; i < 10; i += 1) {
      limiter.recordFailure(ip);
    }
    expect(limiter.isBlocked(ip)).toBe(true);
    now += 15 * 60 * 1000 + 1; // advance past the window
    expect(limiter.isBlocked(ip)).toBe(false);
  });

  it("tracks failures per IP independently", () => {
    let now = 1_000_000;
    const limiter = new LoginRateLimiter({ maxFailures: 3, windowMs: 1000, now: () => now });
    for (let i = 0; i < 3; i += 1) {
      limiter.recordFailure("1.1.1.1");
    }
    expect(limiter.isBlocked("1.1.1.1")).toBe(true);
    expect(limiter.isBlocked("2.2.2.2")).toBe(false);
  });
});
