import { loadEnv } from "./config/env.js";

export function main(): void {
  const env = loadEnv();
  console.log(`language-noti booting in ${env.appEnv}`);
}

main();
