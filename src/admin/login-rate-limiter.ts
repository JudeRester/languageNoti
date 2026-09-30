/**
 * In-memory per-source-IP login rate limiter. The admin page can be reachable
 * on the LAN, so repeated failed logins from one address are throttled. After
 * {@link LoginRateLimiter.maxFailures} failures within the window, further
 * attempts are refused with HTTP 429 until the window rolls off. A successful
 * login clears the counter for that IP.
 *
 * The clock is injectable so tests can advance time deterministically.
 */

const DEFAULT_MAX_FAILURES = 10;
const DEFAULT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

type Entry = {
  /** Timestamps (ms) of failures still within the window. */
  failures: number[];
};

export class LoginRateLimiter {
  readonly maxFailures: number;
  readonly windowMs: number;
  private readonly now: () => number;
  private readonly entries = new Map<string, Entry>();

  constructor(options: { maxFailures?: number; windowMs?: number; now?: () => number } = {}) {
    this.maxFailures = options.maxFailures ?? DEFAULT_MAX_FAILURES;
    this.windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
    this.now = options.now ?? (() => Date.now());
  }

  private prune(entry: Entry, cutoff: number): void {
    entry.failures = entry.failures.filter((ts) => ts > cutoff);
  }

  /** Returns true when the IP has already exceeded the failure threshold. */
  isBlocked(ip: string): boolean {
    const entry = this.entries.get(ip);
    if (!entry) {
      return false;
    }
    const cutoff = this.now() - this.windowMs;
    this.prune(entry, cutoff);
    if (entry.failures.length === 0) {
      this.entries.delete(ip);
      return false;
    }
    return entry.failures.length >= this.maxFailures;
  }

  /** Records a failed attempt for the IP. */
  recordFailure(ip: string): void {
    const cutoff = this.now() - this.windowMs;
    const entry = this.entries.get(ip) ?? { failures: [] };
    this.prune(entry, cutoff);
    entry.failures.push(this.now());
    this.entries.set(ip, entry);
  }

  /** Clears the counter for the IP after a successful login. */
  clear(ip: string): void {
    this.entries.delete(ip);
  }
}
