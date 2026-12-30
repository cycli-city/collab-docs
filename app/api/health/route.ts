import { sql } from "drizzle-orm";

import { json, publicApi } from "@/lib/server/http";

/** For uptime checks: answers only when the database does. */
export const GET = publicApi(async ({ db }) => {
  await db.execute(sql`select 1`);
  return json({ status: "ok" });
});
