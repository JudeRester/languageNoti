import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const repoRoot = process.cwd();
const schedulerPath = join(repoRoot, "scripts/run-production-scheduler.sh");

type RunOptions = {
  flockExit?: number;
  planExit?: number;
  sendExit?: number;
};

function runScheduler(options: RunOptions = {}) {
  const root = mkdtempSync(join(tmpdir(), "language-noti-scheduler-test-"));
  const logPath = join(root, "calls.log");
  const envPath = join(root, ".env");
  writeFileSync(
    envPath,
    [
      'APP_ENV="test"',
      'DATABASE_URL="postgresql://test:test@localhost:5432/test?schema=public"',
      'TELEGRAM_BOT_TOKEN="123456789:test-token-value"',
    ].join("\n"),
  );

  const fake = (name: string, body: string) => {
    const path = join(root, name);
    writeFileSync(path, `#!/usr/bin/env bash\nset -u\n${body}\n`);
    chmodSync(path, 0o700);
    return path;
  };

  const npm = fake(
    "npm",
    'printf \'npm:%s\\n\' "$*" >> "$SCHEDULER_TEST_LOG"\n' +
      'if [[ "$*" == "run plan:once" ]]; then exit "${FAKE_PLAN_EXIT:-0}"; fi\n' +
      'if [[ "$*" == "run send:once" ]]; then exit "${FAKE_SEND_EXIT:-0}"; fi',
  );
  const flock = fake(
    "flock",
    'printf \'flock\\n\' >> "$SCHEDULER_TEST_LOG"\nexit "${FAKE_FLOCK_EXIT:-0}"',
  );

  const result = spawnSync("bash", [schedulerPath], {
    cwd: repoRoot,
    encoding: "utf8",
    env: {
      ...process.env,
      LANGUAGE_NOTI_ENV_FILE: envPath,
      NVM_DIR: join(root, "no-nvm"),
      XDG_RUNTIME_DIR: root,
      SCHEDULER_NPM_BIN: npm,
      SCHEDULER_FLOCK_BIN: flock,
      SCHEDULER_TEST_LOG: logPath,
      FAKE_FLOCK_EXIT: String(options.flockExit ?? 0),
      FAKE_PLAN_EXIT: String(options.planExit ?? 0),
      FAKE_SEND_EXIT: String(options.sendExit ?? 0),
    },
  });
  const calls = readFileSync(logPath, { encoding: "utf8", flag: "a+" });
  rmSync(root, { recursive: true, force: true });
  return { ...result, calls };
}

describe("production scheduler script", () => {
  it("plans before sending due batches", () => {
    const result = runScheduler();

    expect(result.status).toBe(0);
    expect(result.calls).toBe("flock\nnpm:run plan:once\nnpm:run send:once\n");
  });

  it("still runs the sender when planning fails", () => {
    const result = runScheduler({ planExit: 3 });

    expect(result.status).toBe(1);
    expect(result.calls).toContain("npm:run plan:once\nnpm:run send:once");
    expect(result.stderr).toContain("planner=3, sender=0");
  });

  it("fails the service when the sender fails", () => {
    const result = runScheduler({ sendExit: 4 });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("planner=0, sender=4");
  });

  it("does no work when the overlap lock is unavailable", () => {
    const result = runScheduler({ flockExit: 1 });

    expect(result.status).toBe(0);
    expect(result.calls).toBe("flock\n");
  });
});
