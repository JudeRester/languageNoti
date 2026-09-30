import { parseIpAllowlist, type CidrRule } from "../admin/ip-access.js";

export type AppEnv = {
  appEnv: "development" | "test" | "production";
  databaseUrl: string;
  telegramBotToken: string;
  multilingualProfilesEnabled: boolean;
  allowedTelegramUserIds: string[];
  /** Per-slot random jitter (minutes) applied to exposure schedules. 0 = deterministic. */
  exposureJitterMinutes: number;
  /** Opt-in: auto-add local corpus words to vocabulary on /language switch. */
  corpusAutoAddEnabled: boolean;
};

/**
 * Admin web page configuration. Loaded by the dedicated admin server entrypoint
 * only. It is intentionally separate from {@link loadEnv} so the bot process
 * never requires ADMIN_TOKEN and admin startup never alters bot startup.
 */
export type AdminEnv = {
  adminToken: string;
  adminBindHost: string;
  adminPort: number;
  adminHostIsLoopback: boolean;
  /** Network-level allowlist. Empty means no IP restriction (only valid for loopback binds). */
  adminAllowedIpRules: CidrRule[];
};

/** Minimum length for ADMIN_TOKEN. The admin page can grant bot access. */
export const ADMIN_TOKEN_MIN_LENGTH = 32;
export const DEFAULT_ADMIN_BIND_HOST = "127.0.0.1";
export const DEFAULT_ADMIN_PORT = 8787;

const loopbackHosts = new Set(["127.0.0.1", "::1", "localhost"]);

const allowedAppEnvs = new Set(["development", "test", "production"]);

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const appEnv = source.APP_ENV ?? "development";
  if (!allowedAppEnvs.has(appEnv)) {
    throw new Error(`APP_ENV must be one of development, test, production. Received: ${appEnv}`);
  }

  const databaseUrl = requireEnv(source, "DATABASE_URL");
  const telegramBotToken = requireEnv(source, "TELEGRAM_BOT_TOKEN");

  return {
    appEnv: appEnv as AppEnv["appEnv"],
    databaseUrl,
    telegramBotToken,
    multilingualProfilesEnabled: parseBooleanFlag(source.MULTILINGUAL_PROFILES_ENABLED, false, "MULTILINGUAL_PROFILES_ENABLED"),
    allowedTelegramUserIds: parseTelegramUserIds(source.ALLOWED_TELEGRAM_USER_IDS),
    exposureJitterMinutes: parseJitterMinutes(source.EXPOSURE_JITTER_MINUTES),
    corpusAutoAddEnabled: parseBooleanFlag(source.CORPUS_AUTO_ADD_ENABLED, false, "CORPUS_AUTO_ADD_ENABLED"),
  };
}

function parseJitterMinutes(value: string | undefined): number {
  if (value === undefined || value.trim().length === 0) {
    return 0;
  }
  const trimmed = value.trim();
  if (!/^\d{1,3}$/.test(trimmed)) {
    throw new Error("EXPOSURE_JITTER_MINUTES must be a non-negative integer (0-999).");
  }
  return Number(trimmed);
}

function parseTelegramUserIds(value: string | undefined): string[] {
  if (value === undefined || value.trim().length === 0) {
    return [];
  }
  return value.split(",").reduce<string[]>((ids, entry) => {
    const trimmed = entry.trim();
    if (trimmed.length === 0) {
      return ids;
    }
    if (!/^\d+$/.test(trimmed)) {
      throw new Error(
        `ALLOWED_TELEGRAM_USER_IDS must be a comma-separated list of numeric Telegram user IDs. Invalid entry: ${trimmed}`,
      );
    }
    ids.push(trimmed);
    return ids;
  }, []);
}

function parseBooleanFlag(value: string | undefined, defaultValue: boolean, key = "MULTILINGUAL_PROFILES_ENABLED"): boolean {
  if (value === undefined || value.trim().length === 0) {
    return defaultValue;
  }
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }
  throw new Error(`${key} must be true or false.`);
}

function requireEnv(source: NodeJS.ProcessEnv, key: string): string {
  const value = source[key];
  if (!value || value.trim().length === 0) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

/** Returns true when the host refers to a loopback interface. */
export function isLoopbackHost(host: string): boolean {
  return loopbackHosts.has(host.trim().toLowerCase());
}

/**
 * Loads the admin web page configuration. Fails closed:
 * - ADMIN_TOKEN is required and must be at least {@link ADMIN_TOKEN_MIN_LENGTH}
 *   characters; it is never defaulted.
 * - ADMIN_BIND_HOST defaults to 127.0.0.1. A non-loopback host is allowed but
 *   flagged via {@link AdminEnv.adminHostIsLoopback} so the server can warn.
 * - ADMIN_PORT defaults to 8787 and must be a valid TCP port.
 */
export function loadAdminEnv(source: NodeJS.ProcessEnv = process.env): AdminEnv {
  const rawToken = source.ADMIN_TOKEN;
  if (rawToken === undefined || rawToken.length === 0) {
    throw new Error("ADMIN_TOKEN is required for the admin server and must not be empty. Refusing to start.");
  }
  if (rawToken.length < ADMIN_TOKEN_MIN_LENGTH) {
    throw new Error(
      `ADMIN_TOKEN must be at least ${ADMIN_TOKEN_MIN_LENGTH} characters. Refusing to start with a weak token.`,
    );
  }

  const adminBindHost = source.ADMIN_BIND_HOST?.trim() || DEFAULT_ADMIN_BIND_HOST;
  const adminPort = parseAdminPort(source.ADMIN_PORT);
  const adminHostIsLoopback = isLoopbackHost(adminBindHost);

  let adminAllowedIpRules: CidrRule[];
  try {
    adminAllowedIpRules = parseIpAllowlist(source.ADMIN_ALLOWED_CIDRS);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`ADMIN_ALLOWED_CIDRS is invalid: ${detail} Refusing to start.`);
  }

  // Binding beyond loopback without stating who may connect is a silent public
  // exposure of a surface that can grant bot access. Require explicit intent.
  if (!adminHostIsLoopback && adminAllowedIpRules.length === 0) {
    throw new Error(
      `ADMIN_BIND_HOST is ${adminBindHost}, which is not loopback, but ADMIN_ALLOWED_CIDRS is unset. ` +
        `Set ADMIN_ALLOWED_CIDRS (for example "private" or "192.168.0.0/24") to state which networks may reach the admin page. Refusing to start.`,
    );
  }

  return {
    adminToken: rawToken,
    adminBindHost,
    adminPort,
    adminHostIsLoopback,
    adminAllowedIpRules,
  };
}

function parseAdminPort(value: string | undefined): number {
  if (value === undefined || value.trim().length === 0) {
    return DEFAULT_ADMIN_PORT;
  }
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`ADMIN_PORT must be a numeric TCP port. Received: ${trimmed}`);
  }
  const port = Number(trimmed);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`ADMIN_PORT must be an integer between 1 and 65535. Received: ${trimmed}`);
  }
  return port;
}
