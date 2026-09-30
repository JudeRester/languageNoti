/** Outcome of a Telegram command attempt at the access gate. */
export type CommandAttemptOutcome = "allowed" | "refused";

/** A single Telegram command attempt to persist as an audit row. */
export type CommandAttemptInput = {
  telegramUserId: string;
  username?: string | null;
  firstName?: string | null;
  command: string;
  outcome: CommandAttemptOutcome;
  occurredAt: Date;
};

/** One aggregated row per distinct sender, most recent first. */
export type RecentSenderRecord = {
  telegramUserId: string;
  username: string | null;
  firstName: string | null;
  lastCommand: string;
  lastOutcome: CommandAttemptOutcome;
  attemptCount: number;
  lastOccurredAt: Date;
};

/**
 * Audit port for Telegram command attempts. Recording is a fire-and-forget
 * side channel: callers must isolate failures so the bot keeps working.
 */
export type CommandAttemptRepository = {
  /** Persist a single attempt (allowed or refused). */
  record(attempt: CommandAttemptInput): Promise<void>;
  /**
   * Return one aggregated row per distinct telegramUserId carrying the most
   * recent username/firstName, last command, last outcome, total attempt
   * count, and last occurredAt, ordered most-recent-first.
   */
  listRecentSenders(limit: number): Promise<RecentSenderRecord[]>;
  /** Delete rows older than the cutoff and return the number removed. */
  pruneOlderThan(cutoff: Date): Promise<number>;
};
