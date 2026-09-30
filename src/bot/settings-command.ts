import type { UserSettingsRecord } from "../domain/types.js";
import type { UpdateUserSettingsInput } from "../repositories/user-repository.js";
import { validateAllowedWindow, type LocalTime } from "../time/local-date.js";

export type ParseSettingsResult =
  | { ok: true; update: UpdateUserSettingsInput }
  | { ok: false; reason: "unknown_field" | "invalid_value" | "empty_update" };

const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseSettingsCommand(input: string): ParseSettingsResult {
  const parts = input.trim().split(/\s+/).slice(1);
  if (parts.length === 0) {
    return { ok: false, reason: "empty_update" };
  }

  const [field, ...values] = parts;
  if (field === "n" || field === "target") {
    if (values.length !== 1) {
      return { ok: false, reason: "invalid_value" };
    }
    const value = Number(values[0]);
    if (!Number.isInteger(value) || value < 1 || value > 50) {
      return { ok: false, reason: "invalid_value" };
    }
    return { ok: true, update: { dailyTargetCount: value } };
  }

  if (field === "pings" || field === "maxpings") {
    if (values.length !== 1) {
      return { ok: false, reason: "invalid_value" };
    }
    const value = Number(values[0]);
    if (!Number.isInteger(value) || value < 1 || value > 5) {
      return { ok: false, reason: "invalid_value" };
    }
    return { ok: true, update: { maxPingsPerDay: value } };
  }

  if (field === "batch") {
    if (values.length !== 1) {
      return { ok: false, reason: "invalid_value" };
    }
    // "auto" clears the override; a number sets a fixed per-ping size (3-8).
    if (values[0]?.toLowerCase() === "auto") {
      return { ok: true, update: { batchSizeOverride: null } };
    }
    const value = Number(values[0]);
    if (!Number.isInteger(value) || value < 3 || value > 8) {
      return { ok: false, reason: "invalid_value" };
    }
    return { ok: true, update: { batchSizeOverride: value } };
  }

  if (field === "review") {
    if (values.length !== 1) {
      return { ok: false, reason: "invalid_value" };
    }
    const value = Number(values[0]);
    if (!Number.isInteger(value) || value < 1 || value > 10) {
      return { ok: false, reason: "invalid_value" };
    }
    return { ok: true, update: { reviewCount: value } };
  }

  if (field === "window") {
    if (values.length < 1 || values.length > 2) {
      return { ok: false, reason: "invalid_value" };
    }
    const [start, end] = parseWindowValues(values);
    if (!isLocalTime(start) || !isLocalTime(end)) {
      return { ok: false, reason: "invalid_value" };
    }
    try {
      validateAllowedWindow({ start, end });
    } catch {
      return { ok: false, reason: "invalid_value" };
    }
    return { ok: true, update: { allowedWindowStart: start, allowedWindowEnd: end } };
  }

  return { ok: false, reason: "unknown_field" };
}

export function formatSettings(settings: UserSettingsRecord): string {
  return [
    "Settings",
    "",
    `N/day: ${settings.dailyTargetCount}`,
    `Window: ${settings.allowedWindowStart}-${settings.allowedWindowEnd}`,
    `Max pings/day: ${settings.maxPingsPerDay}`,
    `Words/ping: ${settings.batchSizeOverride ?? "auto"}`,
    `Review words: ${settings.reviewCount}`,
    "",
    "Change with:",
    "/settings n 10",
    "/settings window 09:00 21:00",
    "/settings window 09:00-21:00",
    "/settings pings 2",
    "/settings batch 5   (or: batch auto)",
    "/settings review 3",
    "",
    "Changes affect the next planning run.",
  ].join("\n");
}

export function formatSettingsError(): string {
  return [
    "I could not update settings.",
    "",
    "Use one of:",
    "/settings n 10",
    "/settings window 09:00 21:00",
    "/settings pings 2",
    "/settings batch 5   (or: batch auto)",
    "/settings review 3",
    "",
    "Limits: n 1-50, pings 1-5, batch 3-8, review 1-10 (review cannot exceed words/ping), window must be same-day HH:mm.",
  ].join("\n");
}

function isLocalTime(value: string | undefined): value is LocalTime {
  return typeof value === "string" && timePattern.test(value);
}

function parseWindowValues(values: string[]): [string | undefined, string | undefined] {
  if (values.length === 1 && values[0]?.includes("-")) {
    const [start, end] = values[0].split("-", 2);
    return [start, end];
  }
  return [values[0], values[1]];
}
