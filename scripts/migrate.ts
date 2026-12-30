/**
 * Applies migrations to DATABASE_URL. Runs on every deploy before the build (see package.json,
 * vercel-build). Locally there is nothing to run: the embedded database migrates itself.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

import { MIGRATIONS_FOLDER } from "@/lib/db/client";

// Neon's Vercel integration sets both. Migrations take the direct connection, because a
// transaction-mode pooler can break schema changes; the app itself uses the pooled one.
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url && process.env.VERCEL) {
  // Fail the deploy now, rather than ship a site whose every page errors.
  console.error(
    "No database: DATABASE_URL is not set. In the Vercel project, open Storage, create a Neon " +
      "Postgres database, connect it to this project, then redeploy.",
  );
  process.exit(1);
}
if (!url) {
  console.log("DATABASE_URL is not set; the embedded database migrates itself on first use.");
  process.exit(0);
}

const pool = new Pool({ connectionString: url, max: 1 });
try {
  await migrate(drizzle(pool), { migrationsFolder: MIGRATIONS_FOLDER });
  console.log("Migrations applied.");
} finally {
  await pool.end();
}
