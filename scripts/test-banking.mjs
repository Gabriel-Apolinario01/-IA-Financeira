// Ephemeral PostgreSQL shared only with the Python integration test.
import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";

const port = Number(process.env.BANK_TEST_PORT || 55449);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid test port");
const password = randomBytes(24).toString("hex");
const databaseDir = await mkdtemp(join(tmpdir(), "finpilot-banking-"));
const cluster = new EmbeddedPostgres({ databaseDir, port, password, user: "postgres",
  persistent: false, authMethod: "scram-sha-256", autoRehydrateSymlinks: true,
  postgresFlags: ["-h", "127.0.0.1"], onLog: () => {}, onError: console.error });
await cluster.initialise();
const windows = process.platform === "win32";
function control(args) {
  const binary = resolve("node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe");
  const result = spawnSync(binary, [...args, "-D", databaseDir, "-w", "-t", "30"],
    { stdio: "ignore", windowsHide: true, timeout: 35000 });
  if (result.status !== 0) throw new Error("PostgreSQL test cluster " + args[0] + " failed");
}
if (windows) control(["start", "-l", join(databaseDir, "server.log"), "-o", "-h 127.0.0.1 -p " + port]);
else await cluster.start();
try {
  const allowed = /^(path|pathext|systemroot|windir|temp|tmp|home|userprofile|lang|lc_.*)$/i;
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => allowed.test(name)));
  const test = spawnSync(process.env.BANK_TEST_PYTHON || "python", ["-m", "unittest", "-v", "banking.test_environment", "banking.test_service"], {
    stdio: "inherit", env: { ...env, FINPILOT_BANK_PROFILE: "synthetic", TEST_BANK_DSN: "postgresql://postgres:" + password + "@127.0.0.1:" + port + "/postgres" },
  });
  if (test.error) throw test.error;
  process.exitCode = test.status ?? 1;
} finally {
  if (windows) control(["stop", "-m", "fast"]);
  else await cluster.stop();
}
