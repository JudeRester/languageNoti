import { loadAdminEnv, loadEnv } from "../config/env.js";
import { createPrismaClient } from "../prisma/client.js";
import { PrismaAdminUserRepository } from "./prisma-admin-user-repository.js";
import { PrismaAllowlistRepository } from "./prisma-allowlist-repository.js";
import { PrismaCommandAttemptRepository } from "./prisma-command-attempt-repository.js";
import { AdminServer } from "./server.js";
import { LogService } from "./log-service.js";
import { describeIpAllowlist } from "./ip-access.js";
import { MonitoringService } from "./monitoring-service.js";

/**
 * Dedicated, opt-in admin server entrypoint. It is NOT started by the bot
 * process (src/main.ts) and does not touch bot startup. Run it explicitly with
 * `npm run admin:serve`. It fails closed when ADMIN_TOKEN is missing or weak.
 */
export async function main(): Promise<void> {
  const admin = loadAdminEnv();
  const env = loadEnv();

  const prisma = createPrismaClient(env.databaseUrl);
  const allowlistRepository = new PrismaAllowlistRepository(prisma);
  const adminUserRepository = new PrismaAdminUserRepository(prisma);
  const commandAttemptRepository = new PrismaCommandAttemptRepository(prisma);
  const monitoringService = new MonitoringService({ prisma });
  // Every secret the process knows about is stripped from log output before it
  // is rendered, in addition to LogService's shape-based patterns.
  const logService = new LogService({
    secrets: [
      env.telegramBotToken,
      env.databaseUrl,
      process.env.PSQL_DATABASE_URL,
      admin.adminToken,
    ],
  });

  const server = new AdminServer({
    adminToken: admin.adminToken,
    bindHost: admin.adminBindHost,
    port: admin.adminPort,
    hostIsLoopback: admin.adminHostIsLoopback,
    allowlistRepository,
    adminUserRepository,
    monitoringService,
    commandAttemptRepository,
    logService,
    allowedIpRules: admin.adminAllowedIpRules,
    envAllowedTelegramUserIds: env.allowedTelegramUserIds,
  });

  const address = await server.listen();
  console.log(`admin server listening on http://${address.host}:${address.port}`);
  console.log(`admin network restriction: ${describeIpAllowlist(admin.adminAllowedIpRules)}`);

  const stop = async () => {
    await server.close();
    await prisma.$disconnect();
  };
  process.once("SIGINT", () => {
    void stop();
  });
  process.once("SIGTERM", () => {
    void stop();
  });
}

void main().catch((error: unknown) => {
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  console.error(`admin server failed to start: ${detail}`);
  process.exitCode = 1;
});
