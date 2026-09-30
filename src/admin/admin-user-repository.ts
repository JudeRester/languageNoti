/** A full admin account record. The passwordHash is internal and must never
 * be surfaced in list output or rendered HTML. */
export type AdminUserRecord = {
  id: string;
  username: string;
  passwordHash: string;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

/** A safe projection of an account for listing — never carries the hash. */
export type AdminUserSummary = {
  id: string;
  username: string;
  lastLoginAt: Date | null;
  createdAt: Date;
};

export type AdminUserRepository = {
  /** Returns the full record (including hash) for authentication, or null. */
  findByUsername(username: string): Promise<AdminUserRecord | null>;
  /** Creates an account with a pre-computed password hash. */
  create(username: string, passwordHash: string): Promise<AdminUserSummary>;
  /** Updates the password hash for an existing username. Returns false if none. */
  updatePassword(username: string, passwordHash: string): Promise<boolean>;
  /** Records a successful login timestamp for a username. */
  recordLogin(username: string, at: Date): Promise<void>;
  /** Lists accounts WITHOUT the hash. */
  list(): Promise<AdminUserSummary[]>;
  /** Deletes an account by username. Returns false if none existed. */
  delete(username: string): Promise<boolean>;
  /** Number of accounts. Used to refuse deleting the last one. */
  count(): Promise<number>;
};
