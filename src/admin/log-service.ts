import { execFile } from "node:child_process";

/**
 * Units the admin page is allowed to read. This is a fixed allowlist: a request
 * parameter is matched against it rather than being passed through to the
 * command, so no caller-supplied string can reach `journalctl`.
 */
export const READABLE_UNITS = [
  "language-noti-bot.service",
  "language-noti-scheduler.service",
  "language-noti-pilot.service",
] as const;

export type ReadableUnit = (typeof READABLE_UNITS)[number];

/**
 * Human-facing metadata for each readable unit. This is presentation only — the
 * request value is still matched against {@link READABLE_UNITS} by
 * {@link resolveUnit} and never reaches the command. `historical: true` marks a
 * unit whose active boundary has ended, so an empty log view is expected rather
 * than a fault.
 */
export type ReadableUnitInfo = {
  unit: ReadableUnit;
  label: string;
  purpose: string;
  historical: boolean;
};

export const READABLE_UNIT_INFO: Record<ReadableUnit, ReadableUnitInfo> = {
  "language-noti-bot.service": {
    unit: "language-noti-bot.service",
    label: "Telegram bot (live activity)",
    purpose: "The polling bot that answers commands and callbacks. Look here for live activity.",
    historical: false,
  },
  "language-noti-scheduler.service": {
    unit: "language-noti-scheduler.service",
    label: "Exposure scheduler (live activity)",
    purpose: "The recurring planner and sender coordinator. Look here for automatic exposure activity and failures.",
    historical: false,
  },
  "language-noti-pilot.service": {
    unit: "language-noti-pilot.service",
    label: "One-user pilot coordinator (historical)",
    purpose:
      "The completed 2026-08-27–09-02 pilot coordinator. Its timer is disabled/inactive, so this view is normally empty.",
    historical: true,
  },
};

/** Metadata for every readable unit, in the same order as {@link READABLE_UNITS}. */
export const READABLE_UNIT_LIST: ReadableUnitInfo[] = READABLE_UNITS.map(
  (unit) => READABLE_UNIT_INFO[unit],
);

/** Presentation-only lookup for a resolved unit. Never used to gate access. */
export function describeUnit(unit: ReadableUnit): ReadableUnitInfo {
  return READABLE_UNIT_INFO[unit];
}

export const DEFAULT_LOG_LINES = 100;
export const MIN_LOG_LINES = 10;
export const MAX_LOG_LINES = 500;

export type LogQuery = {
  unit: ReadableUnit;
  lines: number;
};

export type LogResult = {
  unit: ReadableUnit;
  lines: number;
  /** Redacted log text, or an empty string when nothing was returned. */
  text: string;
  /** Present when the journal could not be read. */
  error?: string;
};

/**
 * Resolve an untrusted unit value against the fixed allowlist. Unknown values
 * fall back to the bot service rather than being forwarded anywhere.
 */
export function resolveUnit(value: string | null | undefined): ReadableUnit {
  const found = READABLE_UNITS.find((unit) => unit === value);
  return found ?? READABLE_UNITS[0];
}

/** Clamp an untrusted line count into the supported range. */
export function resolveLineCount(value: string | null | undefined): number {
  if (value === null || value === undefined || value.trim().length === 0) {
    return DEFAULT_LOG_LINES;
  }
  if (!/^\d{1,4}$/.test(value.trim())) {
    return DEFAULT_LOG_LINES;
  }
  const parsed = Number.parseInt(value.trim(), 10);
  if (Number.isNaN(parsed)) {
    return DEFAULT_LOG_LINES;
  }
  return Math.min(MAX_LOG_LINES, Math.max(MIN_LOG_LINES, parsed));
}

/**
 * Remove secrets from log text before it is rendered.
 *
 * Two layers on purpose:
 * 1. Exact values from the environment (bot token, database URLs, admin token).
 * 2. Shape-based patterns, because a Telegram API error can embed the bot token
 *    in a URL even when the exact env value was rotated, and connection errors
 *    can embed `postgresql://user:password@host` strings.
 */
export function redactLogText(text: string, secrets: Array<string | undefined>): string {
  let output = text;
  for (const secret of secrets) {
    if (!secret || secret.trim().length === 0) {
      continue;
    }
    output = output.split(secret).join("[REDACTED]");
  }
  // Telegram bot tokens: <digits>:<base64-ish>. No leading \b on purpose — in a
  // grammY error the token appears as `.../bot8123456789:AA...`, where the digits
  // are glued to the `bot` prefix and a word boundary would never match.
  output = output.replace(/\d{6,}:[A-Za-z0-9_-]{20,}/g, "[REDACTED_TELEGRAM_TOKEN]");
  // Credentials inside connection URLs.
  output = output.replace(/\b([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)[^\s:@/]+:[^\s@/]+@/g, "$1[REDACTED]@");
  return output;
}

export type JournalReader = (unit: ReadableUnit, lines: number) => Promise<string>;

/**
 * Read recent journal lines for a unit. The unit is already constrained to the
 * fixed allowlist and the line count is a clamped number, so both arguments are
 * safe. `execFile` is used without a shell so nothing is word-split.
 */
export const readJournal: JournalReader = (unit, lines) =>
  new Promise<string>((resolve, reject) => {
    execFile(
      "journalctl",
      ["--user", "-u", unit, "-n", String(lines), "--no-pager"],
      { timeout: 5000, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error && stdout.trim().length === 0) {
          reject(new Error(stderr.trim() || error.message));
          return;
        }
        resolve(stdout);
      },
    );
  });

export type LogServiceOptions = {
  /** Secret values to strip from output before rendering. */
  secrets: Array<string | undefined>;
  reader?: JournalReader;
};

export class LogService {
  private readonly secrets: Array<string | undefined>;
  private readonly reader: JournalReader;

  constructor(options: LogServiceOptions) {
    this.secrets = options.secrets;
    this.reader = options.reader ?? readJournal;
  }

  async read(query: LogQuery): Promise<LogResult> {
    try {
      const raw = await this.reader(query.unit, query.lines);
      return {
        unit: query.unit,
        lines: query.lines,
        text: redactLogText(raw, this.secrets),
      };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return {
        unit: query.unit,
        lines: query.lines,
        text: "",
        error: redactLogText(detail, this.secrets),
      };
    }
  }
}
