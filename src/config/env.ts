export type AppEnv = {
  appEnv: "development" | "test" | "production";
  databaseUrl: string;
  telegramBotToken: string;
};

const allowedAppEnvs = new Set(["development", "test", "production"]);

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const appEnv = source.APP_ENV ?? "development";
  if (!allowedAppEnvs.has(appEnv)) {
    throw new Error(`APP_ENV must be one of development, test, production. Received: ${appEnv}`);
  }

  const databaseUrl = requireEnv(source, "DATABASE_URL");
  const telegramBotToken = requireEnv(source, "TELEGRAM_BOT_TOKEN");

  return {
    appEnv: appEnv as AppEnv["appEnv"],
    databaseUrl,
    telegramBotToken,
  };
}

function requireEnv(source: NodeJS.ProcessEnv, key: string): string {
  const value = source[key];
  if (!value || value.trim().length === 0) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}
