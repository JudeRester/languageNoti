export type LocalDate = `${number}-${number}-${number}`;
export type LocalTime = `${number}:${number}`;

const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;
const minuteInMs = 60 * 1000;

export type AllowedWindow = {
  start: LocalTime;
  end: LocalTime;
};

export type LocalTimeParts = {
  date: LocalDate;
  hour: number;
  minute: number;
};

export function isValidTimezone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function getLocalDate(date: Date, timeZone: string): LocalDate {
  assertValidTimezone(timeZone);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = partValue(parts, "year");
  const month = partValue(parts, "month");
  const day = partValue(parts, "day");

  return `${year}-${month}-${day}` as LocalDate;
}

export function getLocalTimeParts(date: Date, timeZone: string): LocalTimeParts {
  assertValidTimezone(timeZone);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  return {
    date: `${partValue(parts, "year")}-${partValue(parts, "month")}-${partValue(parts, "day")}` as LocalDate,
    hour: Number(partValue(parts, "hour")),
    minute: Number(partValue(parts, "minute")),
  };
}

export function parseLocalTime(value: string): { hours: number; minutes: number } {
  const match = timePattern.exec(value);
  if (!match) {
    throw new Error(`Invalid local time "${value}". Expected HH:mm.`);
  }

  return {
    hours: Number(match[1]),
    minutes: Number(match[2]),
  };
}

export function minutesSinceMidnight(value: LocalTime): number {
  const parsed = parseLocalTime(value);
  return parsed.hours * 60 + parsed.minutes;
}

export function validateAllowedWindow(window: AllowedWindow): void {
  const start = minutesSinceMidnight(window.start);
  const end = minutesSinceMidnight(window.end);

  if (start >= end) {
    throw new Error("Overnight or empty allowed windows are not supported in v0.1.");
  }
}

export function isWithinAllowedWindow(date: Date, timeZone: string, window: AllowedWindow): boolean {
  validateAllowedWindow(window);
  const local = getLocalTimeParts(date, timeZone);
  const current = local.hour * 60 + local.minute;
  const start = minutesSinceMidnight(window.start);
  const end = minutesSinceMidnight(window.end);

  return current >= start && current < end;
}

export function localDateTimeToUtc(localDate: LocalDate, localTime: LocalTime, timeZone: string): Date {
  assertValidTimezone(timeZone);
  const [year, month, day] = localDate.split("-").map(Number);
  const { hours, minutes } = parseLocalTime(localTime);
  if (!year || !month || !day) {
    throw new Error(`Invalid local date "${localDate}". Expected YYYY-MM-DD.`);
  }

  let guess = Date.UTC(year, month - 1, day, hours, minutes);

  for (let attempts = 0; attempts < 4; attempts += 1) {
    const local = getLocalTimeParts(new Date(guess), timeZone);
    const diffMinutes =
      differenceInLocalMinutes(local, {
        date: localDate,
        hour: hours,
        minute: minutes,
      });

    if (diffMinutes === 0) {
      return new Date(guess);
    }

    guess -= diffMinutes * minuteInMs;
  }

  throw new Error(`Could not convert ${localDate} ${localTime} in ${timeZone} to UTC.`);
}

export function minutesBetweenUtc(a: Date, b: Date): number {
  return Math.trunc(Math.abs(b.getTime() - a.getTime()) / minuteInMs);
}

export function calculateMaxSlotsInWindow(input: {
  window: AllowedWindow;
  minIntervalMinutes: number;
  maxPingsPerDay: number;
}): number {
  validateAllowedWindow(input.window);
  if (input.minIntervalMinutes <= 0) {
    throw new Error("minIntervalMinutes must be greater than 0.");
  }
  if (input.maxPingsPerDay <= 0) {
    return 0;
  }

  const windowMinutes = minutesSinceMidnight(input.window.end) - minutesSinceMidnight(input.window.start);
  const capacity = Math.floor(windowMinutes / input.minIntervalMinutes) + 1;
  return Math.min(input.maxPingsPerDay, capacity);
}

export function buildBatchIdempotencyKey(input: {
  userId: string;
  learningDate: LocalDate;
  sequence: number;
}): string {
  if (input.sequence < 1) {
    throw new Error("Batch sequence must start at 1.");
  }

  return `exposure:${input.userId}:${input.learningDate}:${input.sequence}`;
}

function assertValidTimezone(timeZone: string): void {
  if (!isValidTimezone(timeZone)) {
    throw new Error(`Invalid IANA timezone: ${timeZone}`);
  }
}

function differenceInLocalMinutes(actual: LocalTimeParts, expected: LocalTimeParts): number {
  const actualDate = Date.UTC(
    Number(actual.date.slice(0, 4)),
    Number(actual.date.slice(5, 7)) - 1,
    Number(actual.date.slice(8, 10)),
    actual.hour,
    actual.minute,
  );
  const expectedDate = Date.UTC(
    Number(expected.date.slice(0, 4)),
    Number(expected.date.slice(5, 7)) - 1,
    Number(expected.date.slice(8, 10)),
    expected.hour,
    expected.minute,
  );

  return Math.trunc((actualDate - expectedDate) / minuteInMs);
}

function partValue(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  const part = parts.find((candidate) => candidate.type === type);
  if (!part) {
    throw new Error(`Could not read ${type} from formatted date parts.`);
  }
  return part.value;
}
