import { finpilotEnv } from './finpilot-env.mjs';
import { createPostgresPool } from "./postgres-config.mjs";
import type { Pool, PoolClient, QueryResultRow } from "pg";
import { consumeRate, type SqlGateway, type SqlStatement, type SqlValue } from "./repository";

const globalForAzure = globalThis as typeof globalThis & {
  finpilotAzurePool?: Pool;
  finpilotAzureGateway?: SqlGateway;
};

export function hasAzurePostgresConfig(): boolean {
  if (finpilotEnv('BANK_PROFILE') === 'synthetic') return Boolean(finpilotEnv('SYNTHETIC_DATABASE_URL'));
  return Boolean(
    process.env.AZURE_POSTGRES_CONNECTION_STRING?.trim() ||
      (process.env.AZURE_POSTGRES_HOST?.trim() &&
        process.env.AZURE_POSTGRES_DATABASE?.trim() &&
        process.env.AZURE_POSTGRES_USER?.trim()),
  );
}

export function azurePostgresPool(): Pool {
  return globalForAzure.finpilotAzurePool ??= createPostgresPool();
}

function postgresParameters(sql: string): string {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

function reader(connection: Pool | PoolClient): Pick<SqlGateway, "get"> {
  return {
    async get<T>(sql: string, values: SqlValue[]): Promise<T | null> {
      const result = await connection.query<QueryResultRow>(postgresParameters(sql), values);
      return (result.rows[0] as T | undefined) ?? null;
    },
  };
}

export function azurePostgresGateway(): SqlGateway {
  if (globalForAzure.finpilotAzureGateway) return globalForAzure.finpilotAzureGateway;
  const pool = azurePostgresPool();

  globalForAzure.finpilotAzureGateway = {
    ...reader(pool),
    async run(sql: string, values: SqlValue[]) {
      const result = await pool.query(postgresParameters(sql), values);
      return { changes: result.rowCount ?? 0 };
    },
    async batch(statements: SqlStatement[]) {
      const client = await pool.connect();
      await inTransaction(client, async () => {
        for (const statement of statements) await client.query(postgresParameters(statement.sql), statement.values);
      });
    },
  };
  return globalForAzure.finpilotAzureGateway;
}

export async function consumeAuthRates(identity: string, emailRequest = false): Promise<void> {
  const client = await azurePostgresPool().connect();
  await inTransaction(client, async () => {
    const db = reader(client);
    const now = Date.now();
    const bucket = emailRequest ? "auth-email" : "auth";
    await consumeRate(db, now, "system:auth", bucket, 60);
    await consumeRate(db, now, `auth:${identity}`, bucket, emailRequest ? 3 : 15, 900_000);
  });
}

export async function inTransaction<T>(client: PoolClient, operation: (client: PoolClient) => Promise<T>): Promise<T> {
  let discard = false;
  try {
    await client.query("BEGIN");
    const result = await operation(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { discard = true; }
    throw error;
  } finally {
    client.release(discard);
  }
}

export async function closeAzurePostgresPool(): Promise<void> {
  const pool = globalForAzure.finpilotAzurePool;
  globalForAzure.finpilotAzurePool = undefined;
  globalForAzure.finpilotAzureGateway = undefined;
  if (pool) await pool.end();
}
