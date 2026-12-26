import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import pg from "pg";
import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";

const port = 55880;
const password = randomBytes(24).toString("hex");
const databaseDir = await mkdtemp(join(tmpdir(), "finpilot-upgrade-"));
try {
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
 const db = new pg.Client({host:'127.0.0.1',port,user:'postgres',password,database:'postgres',ssl:false});
 await db.connect();
 try {
   const paths = ["db/azure-postgresql.sql", "banking/schema.sql"];
   const previous = paths.map(path => execFileSync("git", ["show", "fe7348b:" + path],
     { encoding: "utf8", windowsHide: true }));
   const current = await Promise.all(paths.map(path => readFile(path, "utf8")));
   for (const sql of previous) await db.query(sql);

   const snap = randomBytes(64);
   const { rows: [{ reference }] } = await db.query(
     "INSERT INTO bank_connections(reference,owner_id,item_id) VALUES(gen_random_uuid(),'test',gen_random_uuid()) RETURNING reference");
   await db.query("INSERT INTO bank_snapshots(reference,owner_id,institution,ciphertext) VALUES ($1,'test','Ficticia',$2)", [reference, snap]);

   const legacy = ["subject", "generation", "bank_closing"];
   const expanded = [...legacy, "bank_store", "bank_profile", "bank_required"];
   async function check(columns) {
     const view = await db.query("SELECT * FROM las_bank_access LIMIT 0");
     assert.deepEqual(view.fields.map(field => field.name), columns);
     const { rows } = await db.query(
       "SELECT profile, ciphertext FROM bank_deployment CROSS JOIN bank_snapshots WHERE reference=$1", [reference]);
     assert.deepEqual(rows, [{ profile: "sandbox", ciphertext: snap }]);
   }

   await check(legacy);
   for (const action of ["ROLLBACK", "COMMIT", "COMMIT"]) {
     await db.query("BEGIN");
     for (const sql of current) await db.query(sql);
     await check(expanded);
     await db.query(action);
     await check(action === "ROLLBACK" ? legacy : expanded);
   }

   // PostgreSQL rejects removing columns with CREATE OR REPLACE VIEW.
   await db.query("BEGIN");
   await assert.rejects(db.query(previous[0]), { code: "42P16" });
   await db.query("ROLLBACK");
   await check(expanded);

   // Run legacy readers against the upgraded database, keeping the newer DDL.
   await db.query("SELECT subject, generation, bank_closing FROM las_bank_access");
   await check(expanded);
   console.log("OK fe7348b, transactional rollback, double upgrade, ciphertext retained, old DDL rejected, legacy read");
 } finally {
   await db.end();
 }
} finally {
 if (windows) control(["stop", "-m", "fast"]);
 else await cluster.stop();
}
} finally {
 await rm(databaseDir, { recursive: true, force: true });
}
