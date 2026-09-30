import { describe, expect, it } from "vitest";
import { loadEnv } from "../../src/config/env.js";

describe("loadEnv", () => {
  it("loads required environment variables", () => {
    expect(
      loadEnv({
        APP_ENV: "test",
        DATABASE_URL: "postgresql://example",
        TELEGRAM_BOT_TOKEN: "token",
      }),
    ).toEqual({
      appEnv: "test",
      databaseUrl: "postgresql://example",
      telegramBotToken: "token",
      multilingualProfilesEnabled: false,
      allowedTelegramUserIds: [],
      exposureJitterMinutes: 0,
      corpusAutoAddEnabled: false,
    });
  });

  it("parses EXPOSURE_JITTER_MINUTES as a non-negative integer, defaulting to 0", () => {
    expect(
      loadEnv({
        APP_ENV: "test",
        DATABASE_URL: "postgresql://example",
        TELEGRAM_BOT_TOKEN: "token",
        EXPOSURE_JITTER_MINUTES: "45",
      }).exposureJitterMinutes,
    ).toBe(45);
    expect(() =>
      loadEnv({
        APP_ENV: "test",
        DATABASE_URL: "postgresql://example",
        TELEGRAM_BOT_TOKEN: "token",
        EXPOSURE_JITTER_MINUTES: "-5",
      }),
    ).toThrow(/EXPOSURE_JITTER_MINUTES/);
  });

  it("enables multilingual profiles only with an explicit true flag", () => {
    expect(
      loadEnv({
        APP_ENV: "test",
        DATABASE_URL: "postgresql://example",
        TELEGRAM_BOT_TOKEN: "token",
        MULTILINGUAL_PROFILES_ENABLED: "true",
      }).multilingualProfilesEnabled,
    ).toBe(true);
  });

  it("rejects ambiguous multilingual profile flag values", () => {
    expect(() =>
      loadEnv({
        APP_ENV: "test",
        DATABASE_URL: "postgresql://example",
        TELEGRAM_BOT_TOKEN: "token",
        MULTILINGUAL_PROFILES_ENABLED: "yes",
      }),
    ).toThrow(/MULTILINGUAL_PROFILES_ENABLED/);
  });

  it("fails loudly when required values are missing", () => {
    expect(() => loadEnv({ APP_ENV: "test" })).toThrow(/DATABASE_URL/);
  });

  it("defaults the Telegram allowlist to empty when unset", () => {
    expect(
      loadEnv({
        APP_ENV: "test",
        DATABASE_URL: "postgresql://example",
        TELEGRAM_BOT_TOKEN: "token",
      }).allowedTelegramUserIds,
    ).toEqual([]);
  });

  it("treats a whitespace-only allowlist as empty", () => {
    expect(
      loadEnv({
        APP_ENV: "test",
        DATABASE_URL: "postgresql://example",
        TELEGRAM_BOT_TOKEN: "token",
        ALLOWED_TELEGRAM_USER_IDS: "   ",
      }).allowedTelegramUserIds,
    ).toEqual([]);
  });

  it("parses, trims, and drops empty entries from the allowlist", () => {
    expect(
      loadEnv({
        APP_ENV: "test",
        DATABASE_URL: "postgresql://example",
        TELEGRAM_BOT_TOKEN: "token",
        ALLOWED_TELEGRAM_USER_IDS: " 111 , 222,,  333  ,",
      }).allowedTelegramUserIds,
    ).toEqual(["111", "222", "333"]);
  });

  it("rejects non-numeric allowlist entries", () => {
    expect(() =>
      loadEnv({
        APP_ENV: "test",
        DATABASE_URL: "postgresql://example",
        TELEGRAM_BOT_TOKEN: "token",
        ALLOWED_TELEGRAM_USER_IDS: "111,abc",
      }),
    ).toThrow(/ALLOWED_TELEGRAM_USER_IDS/);
  });
});
