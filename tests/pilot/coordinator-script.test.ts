import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const repoRoot = process.cwd();
const coordinatorPath = join(repoRoot, "scripts/run-pilot-coordinator.sh");

type RunOptions = {
  localDate?: string;
  scopeState?: string;
  flockExit?: number;
  coordinateExit?: number;
  postRiskExit?: number;
};

function runCoordinator(options: RunOptions = {}) {
  const root = mkdtempSync(join(tmpdir(), "language-noti-pilot-test-"));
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
    'printf \'npm:%s\\n\' "$*" >> "$PILOT_TEST_LOG"\n' +
      'if [[ "$*" == "run pilot:coordinate" ]]; then exit "${FAKE_COORDINATE_EXIT:-0}"; fi',
  );
  const psql = fake("psql", 'printf \'psql\\n\' >> "$PILOT_TEST_LOG"\nprintf \'%s\\n\' "${FAKE_SCOPE_STATE:-1|1}"');
  const flock = fake("flock", 'printf \'flock\\n\' >> "$PILOT_TEST_LOG"\nexit "${FAKE_FLOCK_EXIT:-0}"');
  const systemctl = fake("systemctl", 'printf \'systemctl:%s\\n\' "$*" >> "$PILOT_TEST_LOG"');
  const senderCheck = fake(
    "sender-check",
    'printf \'sender-risk\\n\' >> "$PILOT_TEST_LOG"\n' +
      'count="$(rg -c \'^sender-risk$\' "$PILOT_TEST_LOG")"\n' +
      'if [[ "$count" -ge 2 ]]; then exit "${FAKE_POST_RISK_EXIT:-0}"; fi',
  );

  const result = spawnSync("bash", [coordinatorPath], {
    cwd: repoRoot,
    encoding: "utf8",
    env: {
      ...process.env,
      LANGUAGE_NOTI_ENV_FILE: envPath,
      NVM_DIR: join(root, "no-nvm"),
      XDG_RUNTIME_DIR: root,
      PILOT_LOCAL_DATE_OVERRIDE: options.localDate ?? "2026-08-27",
      PILOT_NPM_BIN: npm,
      PILOT_PSQL_BIN: psql,
      PILOT_FLOCK_BIN: flock,
      PILOT_SYSTEMCTL_BIN: systemctl,
      PILOT_SENDER_CHECK_BIN: senderCheck,
      PILOT_TEST_LOG: logPath,
      FAKE_SCOPE_STATE: options.scopeState ?? "1|1",
      FAKE_FLOCK_EXIT: String(options.flockExit ?? 0),
      FAKE_COORDINATE_EXIT: String(options.coordinateExit ?? 0),
      FAKE_POST_RISK_EXIT: String(options.postRiskExit ?? 0),
    },
  });
  const calls = readFileSync(logPath, { encoding: "utf8", flag: "a+" });
  rmSync(root, { recursive: true, force: true });
  return { ...result, calls };
}

describe("pilot coordinator script", () => {
  it("disables itself after the final pilot local date without planning or sending", () => {
    const result = runCoordinator({ localDate: "2026-09-03" });

    expect(result.status).toBe(0);
    expect(result.calls).toContain("systemctl:--user disable --now language-noti-pilot.timer");
    expect(result.calls).not.toContain("npm:");
    expect(result.calls).not.toContain("sender-risk");
  });

  it("runs preflight, coordinate, and both sender-risk audits inside the boundary", () => {
    const result = runCoordinator();

    expect(result.status).toBe(0);
    expect(result.calls).toContain("npm:run preflight");
    expect(result.calls).toContain("npm:run pilot:coordinate");
    expect(result.calls.match(/^sender-risk$/gm)).toHaveLength(2);
    const source = readFileSync(join(repoRoot, "src/jobs/pilot-coordinate-once.ts"), "utf8");
    expect(source).toContain("maxBatchesPerRun = 1");
    expect(source).toContain("maxBatches: maxBatchesPerRun");
  });

  it("runs the post-risk audit and disables the timer after a coordinate failure", () => {
    const result = runCoordinator({ coordinateExit: 1 });

    expect(result.status).toBe(1);
    expect(result.calls.match(/^sender-risk$/gm)).toHaveLength(2);
    expect(result.calls).toContain("systemctl:--user disable --now language-noti-pilot.timer");
  });

  it("does no work when the overlap lock is unavailable", () => {
    const result = runCoordinator({ flockExit: 1 });

    expect(result.status).toBe(0);
    expect(result.calls).toBe("flock\n");
  });

  it("does no work and disables the timer when scope is not exactly one eligible user", () => {
    const result = runCoordinator({ scopeState: "2|1" });

    expect(result.status).toBe(1);
    expect(result.calls).toContain("psql");
    expect(result.calls).toContain("systemctl:--user disable --now language-noti-pilot.timer");
    expect(result.calls).not.toContain("npm:");
    expect(result.calls).not.toContain("sender-risk");
  });
});
