/** Creates the demo accounts and documents in DATABASE_URL, once. Safe to run on every deploy. */
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "@/lib/db/schema";
import { seed } from "@/lib/db/seed";

const url = process.env.DATABASE_URL;
if (!url) {
  console.log("DATABASE_URL is not set; the embedded database seeds itself on first use.");
  process.exit(0);
}

const pool = new Pool({ connectionString: url, max: 1 });
try {
  await seed(drizzle(pool, { schema, casing: "snake_case" }));
  console.log("Demo data is in place.");
} finally {
  await pool.end();
}
