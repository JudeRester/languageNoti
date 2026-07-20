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
    });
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
});
