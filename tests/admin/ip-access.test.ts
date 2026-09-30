import { describe, expect, it } from "vitest";
import {
  describeIpAllowlist,
  isAddressAllowed,
  normalizeAddress,
  parseCidrRule,
  parseIpAllowlist,
} from "../../src/admin/ip-access.js";
import { loadAdminEnv } from "../../src/config/env.js";

const STRONG_TOKEN = "x".repeat(40);

describe("normalizeAddress", () => {
  it("maps IPv4-mapped IPv6 to plain IPv4", () => {
    expect(normalizeAddress("::ffff:192.168.0.40")).toBe("192.168.0.40");
    expect(normalizeAddress("::FFFF:10.1.2.3")).toBe("10.1.2.3");
  });

  it("strips an IPv6 zone index", () => {
    expect(normalizeAddress("fe80::1%eth0")).toBe("fe80::1");
  });

  it("leaves plain addresses untouched", () => {
    expect(normalizeAddress("192.168.0.40")).toBe("192.168.0.40");
    expect(normalizeAddress("::1")).toBe("::1");
  });
});

describe("parseCidrRule", () => {
  it("parses an IPv4 CIDR and masks the base", () => {
    expect(parseCidrRule("192.168.0.55/24")).toEqual({ kind: "ipv4", base: 3232235520, maskBits: 24 });
  });

  it("treats a bare IPv4 address as /32", () => {
    const rule = parseCidrRule("192.168.0.40");
    expect(rule).toMatchObject({ kind: "ipv4", maskBits: 32 });
  });

  it("accepts an IPv6 address as an exact match rule", () => {
    expect(parseCidrRule("::1")).toEqual({ kind: "ipv6-exact", value: "::1" });
  });

  it("rejects malformed entries loudly instead of being permissive", () => {
    expect(() => parseCidrRule("not-an-ip")).toThrow();
    expect(() => parseCidrRule("192.168.0.0/33")).toThrow();
    expect(() => parseCidrRule("999.1.1.1")).toThrow();
    expect(() => parseCidrRule("192.168.0.0/abc")).toThrow();
    expect(() => parseCidrRule("::1/64")).toThrow(/Only IPv4 CIDR/);
  });
});

describe("parseIpAllowlist", () => {
  it("returns an empty list when unset or blank", () => {
    expect(parseIpAllowlist(undefined)).toEqual([]);
    expect(parseIpAllowlist("   ")).toEqual([]);
  });

  it("expands the private keyword to RFC1918 plus loopback", () => {
    const summary = describeIpAllowlist(parseIpAllowlist("private"));
    expect(summary).toContain("10.0.0.0/8");
    expect(summary).toContain("172.16.0.0/12");
    expect(summary).toContain("192.168.0.0/16");
    expect(summary).toContain("127.0.0.0/8");
    expect(summary).toContain("::1");
  });

  it("expands the loopback keyword", () => {
    const summary = describeIpAllowlist(parseIpAllowlist("loopback"));
    expect(summary).toContain("127.0.0.0/8");
    expect(summary).not.toContain("192.168.0.0/16");
  });

  it("parses a mixed comma-separated list and ignores empty entries", () => {
    const rules = parseIpAllowlist("192.168.0.0/24, , 10.0.0.5");
    expect(rules).toHaveLength(2);
  });
});

describe("isAddressAllowed", () => {
  it("allows everything when no rules are configured", () => {
    expect(isAddressAllowed([], "8.8.8.8")).toBe(true);
  });

  it("allows an address inside the range and blocks one outside", () => {
    const rules = parseIpAllowlist("192.168.0.0/24");
    expect(isAddressAllowed(rules, "192.168.0.40")).toBe(true);
    expect(isAddressAllowed(rules, "192.168.1.40")).toBe(false);
    expect(isAddressAllowed(rules, "8.8.8.8")).toBe(false);
  });

  it("matches IPv4 clients reported as IPv4-mapped IPv6", () => {
    const rules = parseIpAllowlist("192.168.0.0/24");
    expect(isAddressAllowed(rules, "::ffff:192.168.0.40")).toBe(true);
    expect(isAddressAllowed(rules, "::ffff:8.8.8.8")).toBe(false);
  });

  it("blocks an unknown peer when rules exist", () => {
    const rules = parseIpAllowlist("private");
    expect(isAddressAllowed(rules, undefined)).toBe(false);
    expect(isAddressAllowed(rules, "")).toBe(false);
  });

  it("treats private as covering RFC1918 but not public addresses", () => {
    const rules = parseIpAllowlist("private");
    expect(isAddressAllowed(rules, "192.168.0.40")).toBe(true);
    expect(isAddressAllowed(rules, "10.4.5.6")).toBe(true);
    expect(isAddressAllowed(rules, "172.16.9.9")).toBe(true);
    expect(isAddressAllowed(rules, "127.0.0.1")).toBe(true);
    expect(isAddressAllowed(rules, "172.32.0.1")).toBe(false);
    expect(isAddressAllowed(rules, "1.1.1.1")).toBe(false);
  });

  it("matches an IPv6 loopback peer exactly", () => {
    const rules = parseIpAllowlist("loopback");
    expect(isAddressAllowed(rules, "::1")).toBe(true);
    expect(isAddressAllowed(rules, "fe80::1")).toBe(false);
  });
});

describe("loadAdminEnv network restriction", () => {
  it("allows an empty allowlist for a loopback bind", () => {
    const env = loadAdminEnv({ ADMIN_TOKEN: STRONG_TOKEN } as NodeJS.ProcessEnv);
    expect(env.adminAllowedIpRules).toEqual([]);
    expect(env.adminHostIsLoopback).toBe(true);
  });

  it("refuses a non-loopback bind without ADMIN_ALLOWED_CIDRS", () => {
    expect(() =>
      loadAdminEnv({ ADMIN_TOKEN: STRONG_TOKEN, ADMIN_BIND_HOST: "0.0.0.0" } as NodeJS.ProcessEnv),
    ).toThrow(/ADMIN_ALLOWED_CIDRS is unset/);
  });

  it("accepts a non-loopback bind when the allowlist is stated", () => {
    const env = loadAdminEnv({
      ADMIN_TOKEN: STRONG_TOKEN,
      ADMIN_BIND_HOST: "0.0.0.0",
      ADMIN_ALLOWED_CIDRS: "192.168.0.0/24",
    } as NodeJS.ProcessEnv);
    expect(env.adminHostIsLoopback).toBe(false);
    expect(describeIpAllowlist(env.adminAllowedIpRules)).toBe("192.168.0.0/24");
  });

  it("refuses to start on an invalid ADMIN_ALLOWED_CIDRS value", () => {
    expect(() =>
      loadAdminEnv({ ADMIN_TOKEN: STRONG_TOKEN, ADMIN_ALLOWED_CIDRS: "garbage" } as NodeJS.ProcessEnv),
    ).toThrow(/ADMIN_ALLOWED_CIDRS is invalid/);
  });
});
