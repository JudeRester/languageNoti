import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LOG_LINES,
  describeUnit,
  LogService,
  MAX_LOG_LINES,
  MIN_LOG_LINES,
  READABLE_UNIT_INFO,
  READABLE_UNIT_LIST,
  READABLE_UNITS,
  redactLogText,
  resolveLineCount,
  resolveUnit,
} from "../../src/admin/log-service.js";

describe("resolveUnit", () => {
  it("accepts a unit on the fixed allowlist", () => {
    expect(resolveUnit("language-noti-pilot.service")).toBe("language-noti-pilot.service");
    expect(resolveUnit("language-noti-scheduler.service")).toBe("language-noti-scheduler.service");
  });

  it("falls back to the bot service for unknown values", () => {
    expect(resolveUnit("sshd.service")).toBe(READABLE_UNITS[0]);
    expect(resolveUnit(null)).toBe(READABLE_UNITS[0]);
    expect(resolveUnit(undefined)).toBe(READABLE_UNITS[0]);
  });

  it("refuses injection-shaped values instead of forwarding them", () => {
    expect(resolveUnit("language-noti-bot.service; rm -rf /")).toBe(READABLE_UNITS[0]);
    expect(resolveUnit("$(whoami)")).toBe(READABLE_UNITS[0]);
    expect(resolveUnit("../../etc/passwd")).toBe(READABLE_UNITS[0]);
  });
});

describe("readable unit metadata (presentation only)", () => {
  it("provides a label and purpose for every readable unit", () => {
    expect(READABLE_UNIT_LIST.map((info) => info.unit)).toEqual([...READABLE_UNITS]);
    for (const info of READABLE_UNIT_LIST) {
      expect(info.label.length).toBeGreaterThan(0);
      expect(info.purpose.length).toBeGreaterThan(0);
    }
  });

  it("marks the pilot coordinator as historical and live units as current", () => {
    expect(READABLE_UNIT_INFO["language-noti-pilot.service"].historical).toBe(true);
    expect(READABLE_UNIT_INFO["language-noti-bot.service"].historical).toBe(false);
    expect(READABLE_UNIT_INFO["language-noti-scheduler.service"].historical).toBe(false);
    expect(describeUnit("language-noti-bot.service").label).toContain("live");
    expect(describeUnit("language-noti-scheduler.service").label).toContain("live");
  });

  it("does not affect the access decision — resolveUnit still rejects off-allowlist values", () => {
    expect(resolveUnit("language-noti-admin.service")).toBe(READABLE_UNITS[0]);
    expect(resolveUnit("language-noti-pilot.service")).toBe("language-noti-pilot.service");
  });
});

describe("resolveLineCount", () => {
  it("defaults when absent or blank", () => {
    expect(resolveLineCount(null)).toBe(DEFAULT_LOG_LINES);
    expect(resolveLineCount("")).toBe(DEFAULT_LOG_LINES);
    expect(resolveLineCount("   ")).toBe(DEFAULT_LOG_LINES);
  });

  it("defaults for non-numeric input", () => {
    expect(resolveLineCount("abc")).toBe(DEFAULT_LOG_LINES);
    expect(resolveLineCount("100; ls")).toBe(DEFAULT_LOG_LINES);
    expect(resolveLineCount("-5")).toBe(DEFAULT_LOG_LINES);
  });

  it("clamps into the supported range", () => {
    expect(resolveLineCount("1")).toBe(MIN_LOG_LINES);
    expect(resolveLineCount("9999")).toBe(MAX_LOG_LINES);
    expect(resolveLineCount("250")).toBe(250);
  });
});

describe("redactLogText", () => {
  it("removes exact secret values", () => {
    const text = "connecting with postgresql://u:p@host/db and token abc123";
    const out = redactLogText(text, ["abc123"]);
    expect(out).not.toContain("abc123");
    expect(out).toContain("[REDACTED]");
  });

  it("redacts a Telegram bot token by shape even when not in the secret list", () => {
    const text = "GrammyError: call to https://api.telegram.org/bot8123456789:AAH1z_yQq-ExampleTokenValue99/sendMessage failed";
    const out = redactLogText(text, []);
    expect(out).not.toContain("AAH1z_yQq-ExampleTokenValue99");
    expect(out).toContain("[REDACTED_TELEGRAM_TOKEN]");
  });

  it("redacts credentials embedded in connection URLs by shape", () => {
    const out = redactLogText("failed: postgresql://appuser:sup3rsecret@127.0.0.1:5432/db", []);
    expect(out).not.toContain("sup3rsecret");
    expect(out).toContain("[REDACTED]@");
  });

  it("ignores empty or undefined secrets without corrupting output", () => {
    expect(redactLogText("plain line", [undefined, "", "   "])).toBe("plain line");
  });
});

describe("LogService", () => {
  it("passes the resolved unit and clamped line count to the reader", async () => {
    const reader = vi.fn(async () => "line one\nline two\n");
    const service = new LogService({ secrets: [], reader });

    const result = await service.read({ unit: "language-noti-bot.service", lines: 100 });

    expect(reader).toHaveBeenCalledWith("language-noti-bot.service", 100);
    expect(result.text).toContain("line one");
    expect(result.error).toBeUndefined();
  });

  it("redacts secrets present in journal output", async () => {
    const reader = vi.fn(async () => "boot ok, token=supersecrettoken\n");
    const service = new LogService({ secrets: ["supersecrettoken"], reader });

    const result = await service.read({ unit: "language-noti-bot.service", lines: 50 });

    expect(result.text).not.toContain("supersecrettoken");
    expect(result.text).toContain("[REDACTED]");
  });

  it("reports a read failure instead of throwing, with the message redacted", async () => {
    const reader = vi.fn(async () => {
      throw new Error("journalctl failed for supersecrettoken");
    });
    const service = new LogService({ secrets: ["supersecrettoken"], reader });

    const result = await service.read({ unit: "language-noti-bot.service", lines: 50 });

    expect(result.text).toBe("");
    expect(result.error).toBeDefined();
    expect(result.error).not.toContain("supersecrettoken");
  });
});
