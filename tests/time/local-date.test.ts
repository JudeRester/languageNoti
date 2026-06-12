import { describe, expect, it } from "vitest";
import {
  buildBatchIdempotencyKey,
  calculateMaxSlotsInWindow,
  getLocalDate,
  isValidTimezone,
  isWithinAllowedWindow,
  localDateTimeToUtc,
  minutesSinceMidnight,
  minutesBetweenUtc,
  validateAllowedWindow,
} from "../../src/time/local-date.js";

describe("time helpers", () => {
  it("validates IANA timezones", () => {
    expect(isValidTimezone("Asia/Seoul")).toBe(true);
    expect(isValidTimezone("UTC")).toBe(true);
    expect(isValidTimezone("Not/AZone")).toBe(false);
  });

  it("calculates local date using the user's timezone", () => {
    expect(getLocalDate(new Date("2026-06-11T15:01:00.000Z"), "Asia/Seoul")).toBe("2026-06-12");
    expect(getLocalDate(new Date("2026-06-12T14:59:00.000Z"), "Asia/Seoul")).toBe("2026-06-12");
    expect(getLocalDate(new Date("2026-06-12T15:00:00.000Z"), "Asia/Seoul")).toBe("2026-06-13");
    expect(getLocalDate(new Date("2026-06-12T23:59:00.000Z"), "UTC")).toBe("2026-06-12");
    expect(getLocalDate(new Date("2026-06-12T23:59:00.000Z"), "Asia/Seoul")).toBe("2026-06-13");
  });

  it("parses HH:mm into minutes since midnight", () => {
    expect(minutesSinceMidnight("09:00")).toBe(540);
    expect(minutesSinceMidnight("21:00")).toBe(1260);
  });

  it("rejects empty or overnight windows for v0.1", () => {
    expect(() => validateAllowedWindow({ start: "09:00", end: "21:00" })).not.toThrow();
    expect(() => validateAllowedWindow({ start: "21:00", end: "09:00" })).toThrow(/Overnight/);
    expect(() => validateAllowedWindow({ start: "09:00", end: "09:00" })).toThrow(/Overnight/);
  });

  it("uses an inclusive start and exclusive end for allowed windows", () => {
    const window = { start: "09:00" as const, end: "21:00" as const };
    expect(isWithinAllowedWindow(new Date("2026-06-12T00:00:00.000Z"), "Asia/Seoul", window)).toBe(true);
    expect(isWithinAllowedWindow(new Date("2026-06-12T11:59:00.000Z"), "Asia/Seoul", window)).toBe(true);
    expect(isWithinAllowedWindow(new Date("2026-06-12T12:00:00.000Z"), "Asia/Seoul", window)).toBe(false);
  });

  it("converts a local date and time to UTC", () => {
    expect(localDateTimeToUtc("2026-06-12", "09:00", "Asia/Seoul").toISOString()).toBe("2026-06-12T00:00:00.000Z");
  });

  it("calculates absolute minute differences between UTC instants", () => {
    expect(minutesBetweenUtc(new Date("2026-06-12T00:00:00.000Z"), new Date("2026-06-12T01:30:00.000Z"))).toBe(90);
  });

  it("calculates maximum slots in a window", () => {
    expect(calculateMaxSlotsInWindow({ window: { start: "09:00", end: "21:00" }, minIntervalMinutes: 90, maxPingsPerDay: 2 })).toBe(2);
    expect(calculateMaxSlotsInWindow({ window: { start: "09:00", end: "10:00" }, minIntervalMinutes: 90, maxPingsPerDay: 2 })).toBe(1);
  });

  it("creates deterministic batch idempotency keys", () => {
    expect(buildBatchIdempotencyKey({ userId: "user_1", learningDate: "2026-06-12", sequence: 1 })).toBe(
      "exposure:user_1:2026-06-12:1",
    );
  });
});
