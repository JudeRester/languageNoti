import { loadEnv } from "../config/env.js";
import { createPrismaClient } from "../prisma/client.js";
import { PrismaAdminUserRepository } from "./prisma-admin-user-repository.js";
import { hashPassword, WeakPasswordError } from "./password.js";

/**
 * Non-interactive CLI to bootstrap or reset an administrator account.
 *
 * Reads the username and password from ARGV or environment variables — never
 * from an interactive prompt — and never echoes the password. Run it once to
 * create the first account, then retire the break-glass ADMIN_TOKEN login.
 *
 * Usage:
 *   ADMIN_USERNAME=admin ADMIN_PASSWORD='a-strong-passphrase' npm run admin:user:create
 *   npm run admin:user:create -- --username admin --password 'a-strong-passphrase'
 *
 * The password must be at least 12 characters. If the username already exists,
 * its password is updated.
 */

const USERNAME_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

function parseArgs(argv: string[]): { username?: string; password?: string } {
  const out: { username?: string; password?: string } = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if ((arg === "--username" || arg === "-u") && next !== undefined) {
      out.username = next;
      i += 1;
    } else if ((arg === "--password" || arg === "-p") && next !== undefined) {
      out.password = next;
      i += 1;
    } else if (arg?.startsWith("--username=")) {
      out.username = arg.slice("--username=".length);
    } else if (arg?.startsWith("--password=")) {
      out.password = arg.slice("--password=".length);
    }
  }
  return out;
}

export async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const username = (args.username ?? process.env.ADMIN_USERNAME ?? "").trim();
  const password = args.password ?? process.env.ADMIN_PASSWORD ?? "";

  if (!USERNAME_PATTERN.test(username)) {
    throw new Error(
      "A username is required (1–64 chars: letters, digits, dot, underscore, hyphen). " +
        "Provide --username or ADMIN_USERNAME.",
    );
  }
  if (password.length === 0) {
    throw new Error("A password is required. Provide --password or ADMIN_PASSWORD. It is never echoed.");
  }

  let passwordHash: string;
  try {
    passwordHash = hashPassword(password);
  } catch (error) {
    if (error instanceof WeakPasswordError) {
      throw new Error(error.message);
    }
    throw error;
  }

  const env = loadEnv();
  const prisma = createPrismaClient(env.databaseUrl);
  const repository = new PrismaAdminUserRepository(prisma);
  try {
    const existing = await repository.findByUsername(username);
    if (existing) {
      await repository.updatePassword(username, passwordHash);
      console.log(`Updated password for existing admin account "${username}".`);
    } else {
      await repository.create(username, passwordHash);
      console.log(`Created admin account "${username}".`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  const detail = error instanceof Error ? error.message : String(error);
  console.error(`admin:user:create failed: ${detail}`);
  process.exitCode = 1;
});
