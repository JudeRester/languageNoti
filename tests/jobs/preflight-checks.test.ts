import { describe, expect, it } from "vitest";
import { checkTelegramToken, errorMessage, evaluatePreflightOk } from "../../src/jobs/preflight-checks.js";

describe("checkTelegramToken", () => {
  it("accepts Telegram-looking sandbox tokens", () => {
    expect(checkTelegramToken("123456789:abcdefghijklmnopqrstuvwxyz")).toEqual({
      valid: true,
      warnings: [],
    });
  });

  it("trims surrounding whitespace before checking token shape", () => {
    expect(checkTelegramToken("  123456789:abcdefghijklmnopqrstuvwxyz  ")).toEqual({
      valid: true,
      warnings: [],
    });
  });

  it("rejects the example placeholder", () => {
    expect(checkTelegramToken("replace-me")).toEqual({
      valid: false,
      warnings: [
        "TELEGRAM_BOT_TOKEN is still the .env.example placeholder.",
        "TELEGRAM_BOT_TOKEN does not look like a Telegram bot token.",
      ],
    });
  });

  it("rejects non-empty but malformed tokens", () => {
    expect(checkTelegramToken("not-empty")).toMatchObject({
      valid: false,
      warnings: ["TELEGRAM_BOT_TOKEN does not look like a Telegram bot token."],
    });
  });

  it("rejects empty tokens", () => {
    expect(checkTelegramToken("")).toMatchObject({
      valid: false,
      warnings: ["TELEGRAM_BOT_TOKEN does not look like a Telegram bot token."],
    });
  });
});

describe("evaluatePreflightOk", () => {
  const readyInput = {
    telegramTokenValid: true,
    missingTables: [],
    missingEnums: [],
    failedModelChecks: [],
    migrationTableExists: true,
    appliedMigrationCount: 1,
    unresolvedMigrationCount: 0,
  };

  it("passes only when token, schema, model, and migration checks all pass", () => {
    expect(evaluatePreflightOk(readyInput)).toBe(true);
  });

  it("fails when a migration is missing or unresolved", () => {
    expect(evaluatePreflightOk({ ...readyInput, migrationTableExists: false })).toBe(false);
    expect(evaluatePreflightOk({ ...readyInput, appliedMigrationCount: 0 })).toBe(false);
    expect(evaluatePreflightOk({ ...readyInput, unresolvedMigrationCount: 1 })).toBe(false);
  });

  it("fails when schema or model checks report gaps", () => {
    expect(evaluatePreflightOk({ ...readyInput, missingTables: ["users"] })).toBe(false);
    expect(evaluatePreflightOk({ ...readyInput, missingEnums: ["UserStatus"] })).toBe(false);
    expect(evaluatePreflightOk({ ...readyInput, failedModelChecks: ["user"] })).toBe(false);
  });

  it("fails when the Telegram token is malformed", () => {
    expect(evaluatePreflightOk({ ...readyInput, telegramTokenValid: false })).toBe(false);
  });
});

describe("errorMessage", () => {
  it("preserves Error messages and stringifies unknown values", () => {
    expect(errorMessage(new Error("boom"))).toBe("boom");
    expect(errorMessage("plain")).toBe("plain");
  });
});
