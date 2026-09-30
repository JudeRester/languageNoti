import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/**
 * Password hashing for admin accounts using node:crypto scrypt ONLY — no
 * external dependencies. Hashes are stored as a self-describing string so the
 * cost parameters can evolve without a migration:
 *
 *   scrypt$<N>$<r>$<p>$<saltHex>$<hashHex>
 *
 * Verification is constant-time via crypto.timingSafeEqual on equal-length
 * buffers. Plaintext passwords are never stored or logged.
 */

/** Minimum accepted password length. Enforced on create and change. */
export const MIN_PASSWORD_LENGTH = 12;

/** Current scrypt cost parameters. Stored in the hash so they can change later. */
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
const SALT_BYTES = 16;

const ALGORITHM = "scrypt";

/**
 * scrypt requires maxmem large enough for N*r*p*128 plus overhead. The default
 * 32 MiB cap is too small for N=16384; set an explicit generous ceiling so both
 * hashing and verification succeed deterministically.
 */
const MAX_MEM = 64 * 1024 * 1024;

export class WeakPasswordError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WeakPasswordError";
  }
}

/** Throws {@link WeakPasswordError} when the password is shorter than the minimum. */
export function assertPasswordStrength(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new WeakPasswordError(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    );
  }
}

function deriveKey(password: string, salt: Buffer, n: number, r: number, p: number): Buffer {
  return scryptSync(password, salt, KEY_LENGTH, { N: n, r, p, maxmem: MAX_MEM });
}

/**
 * Hashes a password after enforcing the minimum length. Returns the
 * self-describing stored string. Uses a fresh 16-byte random salt.
 */
export function hashPassword(password: string): string {
  assertPasswordStrength(password);
  const salt = randomBytes(SALT_BYTES);
  const derived = deriveKey(password, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P);
  return `${ALGORITHM}$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("hex")}$${derived.toString("hex")}`;
}

type ParsedHash = {
  n: number;
  r: number;
  p: number;
  salt: Buffer;
  hash: Buffer;
};

/** Parses a stored hash string. Returns null when the format is not recognized. */
export function parseStoredHash(stored: string): ParsedHash | null {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== ALGORITHM) {
    return null;
  }
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const saltHex = parts[4] ?? "";
  const hashHex = parts[5] ?? "";
  if (
    !Number.isInteger(n) ||
    !Number.isInteger(r) ||
    !Number.isInteger(p) ||
    n <= 0 ||
    r <= 0 ||
    p <= 0 ||
    !/^[0-9a-f]+$/i.test(saltHex) ||
    !/^[0-9a-f]+$/i.test(hashHex) ||
    saltHex.length === 0 ||
    hashHex.length === 0
  ) {
    return null;
  }
  return {
    n,
    r,
    p,
    salt: Buffer.from(saltHex, "hex"),
    hash: Buffer.from(hashHex, "hex"),
  };
}

/**
 * Verifies a password against a stored hash in constant time relative to the
 * candidate. Returns false for any malformed hash rather than throwing, so a
 * decoy hash can be used to keep failure timing uniform.
 */
export function verifyPassword(password: string, stored: string): boolean {
  const parsed = parseStoredHash(stored);
  if (!parsed) {
    return false;
  }
  const derived = deriveKey(password, parsed.salt, parsed.n, parsed.r, parsed.p);
  if (derived.length !== parsed.hash.length) {
    return false;
  }
  return timingSafeEqual(derived, parsed.hash);
}

/**
 * A fixed decoy hash used to keep the failure path's timing uniform when a
 * username does not exist. Generated once at module load with the current cost
 * parameters so a dummy verification does the same work as a real one.
 */
export const DECOY_HASH: string = hashPassword("decoy-password-not-a-real-secret");
