import { mkdir } from "node:fs/promises";
import path from "node:path";

import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import * as schema from "./schema";

/**
 * One Postgres for every environment:
 * - DATABASE_URL set (production, CI): a pooled connection to that server.
 * - Not set (local development): PGlite, Postgres compiled to WebAssembly, in `.data/`. It is
 *   migrated and seeded on first use, so `npm run dev` needs no database at all.
 *
 * Both speak the same SQL, so the schema, migrations and queries are shared. Tests use an
 * in-memory PGlite each (see tests/db.ts).
 */
export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** Anything a query can run on: the database, or a transaction inside it. */
export type Executor = Database | Transaction;

export const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle");

const globalForDb = globalThis as unknown as { marginDb?: Promise<Database> };

export function getDb(): Promise<Database> {
  // Kept on globalThis so hot reloads in development reuse one connection.
  globalForDb.marginDb ??= connect().catch((error: unknown) => {
    globalForDb.marginDb = undefined;
    throw error;
  });
  return globalForDb.marginDb;
}

async function connect(): Promise<Database> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { Pool } = await import("pg");
    // Serverless functions each hold a small pool; Neon's pooler multiplexes them.
    const pool = new Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10_000 });
    return drizzle(pool, { schema, casing: "snake_case" });
  }
  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_EMBEDDED_DB) {
    throw new Error(
      "DATABASE_URL is not set. Set it to a Postgres connection string (see README, Deploy).",
    );
  }
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  const db = await openPglite(dir);
  const { seed } = await import("./seed");
  await seed(db);
  return db;
}

/** Opens (or creates) a PGlite database and brings it up to the latest migration. */
export async function openPglite(dataDir?: string): Promise<Database> {
  const { PGlite } = await import("@electric-sql/pglite");
  // PGlite creates its own folder but not the ones above it (a fresh checkout has no .data/).
  if (dataDir) await mkdir(path.dirname(dataDir), { recursive: true });
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = new PGlite(dataDir);
  const db = drizzle(client, { schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return db as unknown as Database;
}
