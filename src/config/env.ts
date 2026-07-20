export type AppEnv = {
  appEnv: "development" | "test" | "production";
  databaseUrl: string;
  telegramBotToken: string;
  multilingualProfilesEnabled: boolean;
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
    multilingualProfilesEnabled: parseBooleanFlag(source.MULTILINGUAL_PROFILES_ENABLED, false),
  };
}

function parseBooleanFlag(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined || value.trim().length === 0) {
    return defaultValue;
  }
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }
  throw new Error("MULTILINGUAL_PROFILES_ENABLED must be true or false.");
}

function requireEnv(source: NodeJS.ProcessEnv, key: string): string {
  const value = source[key];
  if (!value || value.trim().length === 0) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}
