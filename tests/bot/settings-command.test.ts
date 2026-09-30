import { describe, expect, it } from "vitest";
import { formatSettings, parseSettingsCommand } from "../../src/bot/settings-command.js";
import type { UserSettingsRecord } from "../../src/domain/types.js";

describe("parseSettingsCommand", () => {
  it("parses daily target, window, and max pings updates", () => {
    expect(parseSettingsCommand("/settings n 15")).toEqual({ ok: true, update: { dailyTargetCount: 15 } });
    expect(parseSettingsCommand("/settings target 20")).toEqual({ ok: true, update: { dailyTargetCount: 20 } });
    expect(parseSettingsCommand("/settings window 08:30 20:00")).toEqual({
      ok: true,
      update: { allowedWindowStart: "08:30", allowedWindowEnd: "20:00" },
    });
    expect(parseSettingsCommand("/settings window 08:30-20:00")).toEqual({
      ok: true,
      update: { allowedWindowStart: "08:30", allowedWindowEnd: "20:00" },
    });
    expect(parseSettingsCommand("/settings pings 3")).toEqual({ ok: true, update: { maxPingsPerDay: 3 } });
    expect(parseSettingsCommand("/settings batch 5")).toEqual({ ok: true, update: { batchSizeOverride: 5 } });
    expect(parseSettingsCommand("/settings batch auto")).toEqual({ ok: true, update: { batchSizeOverride: null } });
    expect(parseSettingsCommand("/settings review 4")).toEqual({ ok: true, update: { reviewCount: 4 } });
  });

  it("rejects out-of-range batch and review values", () => {
    expect(parseSettingsCommand("/settings batch 2")).toEqual({ ok: false, reason: "invalid_value" });
    expect(parseSettingsCommand("/settings batch 9")).toEqual({ ok: false, reason: "invalid_value" });
    expect(parseSettingsCommand("/settings review 0")).toEqual({ ok: false, reason: "invalid_value" });
    expect(parseSettingsCommand("/settings review 11")).toEqual({ ok: false, reason: "invalid_value" });
  });

  it("rejects unsupported or unsafe values", () => {
    expect(parseSettingsCommand("/settings")).toEqual({ ok: false, reason: "empty_update" });
    expect(parseSettingsCommand("/settings n 0")).toEqual({ ok: false, reason: "invalid_value" });
    expect(parseSettingsCommand("/settings n 51")).toEqual({ ok: false, reason: "invalid_value" });
    expect(parseSettingsCommand("/settings n 10 20")).toEqual({ ok: false, reason: "invalid_value" });
    expect(parseSettingsCommand("/settings window 21:00 09:00")).toEqual({ ok: false, reason: "invalid_value" });
    expect(parseSettingsCommand("/settings window 08:00 20:00 21:00")).toEqual({ ok: false, reason: "invalid_value" });
    expect(parseSettingsCommand("/settings pings 6")).toEqual({ ok: false, reason: "invalid_value" });
    expect(parseSettingsCommand("/settings pings 2 3")).toEqual({ ok: false, reason: "invalid_value" });
    expect(parseSettingsCommand("/settings timezone Asia/Seoul")).toEqual({ ok: false, reason: "unknown_field" });
  });
});

describe("formatSettings", () => {
  it("formats current settings and examples", () => {
    const settings: UserSettingsRecord = {
      userId: "user_1",
      dailyTargetCount: 10,
      allowedWindowStart: "09:00",
      allowedWindowEnd: "21:00",
      maxPingsPerDay: 2,
      minPingIntervalMinutes: 90,
      carryoverEnabled: true,
      reviewCount: 3,
    };

    expect(formatSettings(settings)).toContain("N/day: 10");
    expect(formatSettings(settings)).toContain("Window: 09:00-21:00");
    expect(formatSettings(settings)).toContain("/settings pings 2");
    expect(formatSettings(settings)).toContain("Changes affect the next planning run.");
  });
});
