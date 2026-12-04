// Ephemeral PostgreSQL shared only with the Python integration test.
import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";

const port = Number(process.env.BANK_TEST_PORT || 55449);
const password = randomBytes(24).toString("hex");
const databaseDir = await mkdtemp(join(tmpdir(), "las-banking-"));
const cluster = new EmbeddedPostgres({ databaseDir, port, password, user: "postgres",
  persistent: false, authMethod: "scram-sha-256", autoRehydrateSymlinks: true,
  postgresFlags: ["-h", "127.0.0.1"], onLog: () => {}, onError: console.error });
await cluster.initialise();
await cluster.start();
try {
  const test = spawnSync(process.env.BANK_TEST_PYTHON || "python", ["-m", "unittest", "-v", "banking.test_service"], {
    stdio: "inherit", env: { ...process.env, TEST_BANK_DSN: "postgresql://postgres:" + password + "@127.0.0.1:" + port + "/postgres" },
  });
  if (test.error) throw test.error;
  process.exitCode = test.status ?? 1;
} finally {
  await cluster.stop();
}
