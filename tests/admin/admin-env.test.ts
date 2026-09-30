import { describe, expect, it } from "vitest";
import {
  ADMIN_TOKEN_MIN_LENGTH,
  DEFAULT_ADMIN_BIND_HOST,
  DEFAULT_ADMIN_PORT,
  isLoopbackHost,
  loadAdminEnv,
} from "../../src/config/env.js";

const strongToken = "x".repeat(ADMIN_TOKEN_MIN_LENGTH);

describe("loadAdminEnv", () => {
  it("refuses to start when ADMIN_TOKEN is missing", () => {
    expect(() => loadAdminEnv({})).toThrow(/ADMIN_TOKEN is required/);
  });

  it("refuses to start when ADMIN_TOKEN is empty", () => {
    expect(() => loadAdminEnv({ ADMIN_TOKEN: "" })).toThrow(/ADMIN_TOKEN is required/);
  });

  it("refuses to start when ADMIN_TOKEN is shorter than 32 characters", () => {
    expect(() => loadAdminEnv({ ADMIN_TOKEN: "x".repeat(ADMIN_TOKEN_MIN_LENGTH - 1) })).toThrow(
      /at least 32 characters/,
    );
  });

  it("accepts a strong token and applies host/port defaults", () => {
    const env = loadAdminEnv({ ADMIN_TOKEN: strongToken });
    expect(env.adminToken).toBe(strongToken);
    expect(env.adminBindHost).toBe(DEFAULT_ADMIN_BIND_HOST);
    expect(env.adminPort).toBe(DEFAULT_ADMIN_PORT);
    expect(env.adminHostIsLoopback).toBe(true);
  });

  it("flags a non-loopback bind host when a network allowlist is stated", () => {
    // A non-loopback bind now requires ADMIN_ALLOWED_CIDRS; see ip-access tests
    // for the refusal case.
    const env = loadAdminEnv({
      ADMIN_TOKEN: strongToken,
      ADMIN_BIND_HOST: "0.0.0.0",
      ADMIN_ALLOWED_CIDRS: "private",
    });
    expect(env.adminHostIsLoopback).toBe(false);
    expect(env.adminAllowedIpRules.length).toBeGreaterThan(0);
  });

  it("rejects a non-numeric ADMIN_PORT", () => {
    expect(() => loadAdminEnv({ ADMIN_TOKEN: strongToken, ADMIN_PORT: "abc" })).toThrow(/numeric TCP port/);
  });

  it("rejects an out-of-range ADMIN_PORT", () => {
    expect(() => loadAdminEnv({ ADMIN_TOKEN: strongToken, ADMIN_PORT: "70000" })).toThrow(/between 1 and 65535/);
  });

  it("recognizes loopback hosts", () => {
    expect(isLoopbackHost("127.0.0.1")).toBe(true);
    expect(isLoopbackHost("::1")).toBe(true);
    expect(isLoopbackHost("localhost")).toBe(true);
    expect(isLoopbackHost("10.0.0.5")).toBe(false);
  });
});
