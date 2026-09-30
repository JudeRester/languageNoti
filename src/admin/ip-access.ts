import { isIP } from "node:net";

/**
 * Network-level access control for the admin server.
 *
 * This is enforced on the raw socket address only. `X-Forwarded-For` and similar
 * headers are deliberately ignored: they are attacker-controlled unless a trusted
 * proxy sets them, and this server does not assume a proxy. If you put a reverse
 * proxy in front, restrict at the proxy instead.
 *
 * IPv4 CIDR matching is exact. IPv4-mapped IPv6 addresses (`::ffff:192.168.0.40`,
 * which is what Node reports for IPv4 clients on a dual-stack socket) are
 * normalized to their IPv4 form before matching. IPv6 support is limited to exact
 * address matches; IPv6 prefix matching is not implemented.
 */

/** RFC1918 private ranges plus loopback. */
export const PRIVATE_RANGES = [
  "10.0.0.0/8",
  "172.16.0.0/12",
  "192.168.0.0/16",
  "127.0.0.0/8",
  "::1",
] as const;

export const LOOPBACK_RANGES = ["127.0.0.0/8", "::1"] as const;

export type CidrRule =
  | { kind: "ipv4"; base: number; maskBits: number }
  | { kind: "ipv6-exact"; value: string };

/** Normalize an IPv4-mapped IPv6 address to plain IPv4; otherwise return as-is. */
export function normalizeAddress(address: string): string {
  const trimmed = address.trim();
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(trimmed);
  if (mapped?.[1]) {
    return mapped[1];
  }
  // Strip a zone index such as fe80::1%eth0.
  const zoneIndex = trimmed.indexOf("%");
  return zoneIndex === -1 ? trimmed : trimmed.slice(0, zoneIndex);
}

function ipv4ToNumber(value: string): number | null {
  const parts = value.split(".");
  if (parts.length !== 4) {
    return null;
  }
  let result = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return null;
    }
    const octet = Number.parseInt(part, 10);
    if (octet > 255) {
      return null;
    }
    result = result * 256 + octet;
  }
  return result >>> 0;
}

/**
 * Parse one rule: an IPv4 CIDR, a bare IPv4 address (treated as /32), or an
 * IPv6 address matched exactly. Throws on anything else so misconfiguration is
 * loud rather than silently permissive.
 */
export function parseCidrRule(entry: string): CidrRule {
  const value = entry.trim();
  if (value.length === 0) {
    throw new Error("Empty CIDR entry.");
  }

  const slash = value.indexOf("/");
  if (slash === -1) {
    const normalized = normalizeAddress(value);
    if (isIP(normalized) === 4) {
      const base = ipv4ToNumber(normalized);
      if (base === null) {
        throw new Error(`Invalid IPv4 address: ${entry}`);
      }
      return { kind: "ipv4", base, maskBits: 32 };
    }
    if (isIP(normalized) === 6) {
      return { kind: "ipv6-exact", value: normalized.toLowerCase() };
    }
    throw new Error(`Invalid IP address: ${entry}`);
  }

  const address = value.slice(0, slash);
  const bitsText = value.slice(slash + 1);
  if (!/^\d{1,2}$/.test(bitsText)) {
    throw new Error(`Invalid CIDR prefix length: ${entry}`);
  }
  const maskBits = Number.parseInt(bitsText, 10);

  if (isIP(address) !== 4) {
    throw new Error(`Only IPv4 CIDR ranges are supported. Received: ${entry}`);
  }
  if (maskBits > 32) {
    throw new Error(`IPv4 CIDR prefix length must be 0-32. Received: ${entry}`);
  }
  const base = ipv4ToNumber(address);
  if (base === null) {
    throw new Error(`Invalid IPv4 address in CIDR: ${entry}`);
  }
  const mask = maskBits === 0 ? 0 : (0xffffffff << (32 - maskBits)) >>> 0;
  return { kind: "ipv4", base: (base & mask) >>> 0, maskBits };
}

/**
 * Expand keywords and parse a comma-separated allowlist.
 * Keywords: `private` (RFC1918 + loopback), `loopback`.
 */
export function parseIpAllowlist(value: string | undefined): CidrRule[] {
  if (value === undefined || value.trim().length === 0) {
    return [];
  }
  const rules: CidrRule[] = [];
  for (const raw of value.split(",")) {
    const entry = raw.trim();
    if (entry.length === 0) {
      continue;
    }
    const keyword = entry.toLowerCase();
    if (keyword === "private") {
      for (const range of PRIVATE_RANGES) {
        rules.push(parseCidrRule(range));
      }
      continue;
    }
    if (keyword === "loopback") {
      for (const range of LOOPBACK_RANGES) {
        rules.push(parseCidrRule(range));
      }
      continue;
    }
    rules.push(parseCidrRule(entry));
  }
  return rules;
}

/**
 * Whether a remote address is permitted. An empty rule list means "no network
 * restriction configured" and returns true; the caller decides whether an empty
 * list is acceptable for its bind host.
 */
export function isAddressAllowed(rules: CidrRule[], remoteAddress: string | undefined): boolean {
  if (rules.length === 0) {
    return true;
  }
  if (!remoteAddress) {
    // An unknown peer cannot be proven to be in range.
    return false;
  }
  const normalized = normalizeAddress(remoteAddress);

  if (isIP(normalized) === 4) {
    const value = ipv4ToNumber(normalized);
    if (value === null) {
      return false;
    }
    return rules.some((rule) => {
      if (rule.kind !== "ipv4") {
        return false;
      }
      const mask = rule.maskBits === 0 ? 0 : (0xffffffff << (32 - rule.maskBits)) >>> 0;
      return ((value & mask) >>> 0) === rule.base;
    });
  }

  const lowered = normalized.toLowerCase();
  return rules.some((rule) => rule.kind === "ipv6-exact" && rule.value === lowered);
}

/** Human-readable summary for the admin UI and boot log. */
export function describeIpAllowlist(rules: CidrRule[]): string {
  if (rules.length === 0) {
    return "not restricted";
  }
  return rules
    .map((rule) =>
      rule.kind === "ipv4"
        ? `${numberToIpv4(rule.base)}/${rule.maskBits}`
        : rule.value,
    )
    .join(", ");
}

function numberToIpv4(value: number): string {
  return [24, 16, 8, 0].map((shift) => (value >>> shift) & 0xff).join(".");
}
