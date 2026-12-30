import { randomUUID } from "node:crypto";

import { type Database, openPglite } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import type { DocContent } from "@/lib/editor/content";

/** A fresh Postgres (PGlite, in memory) with every migration applied. */
export function testDatabase(): Promise<Database> {
  return openPglite();
}

// A real scrypt hash of "password", so tests that sign in work without paying for hashing.
const PASSWORD_HASH =
  "scrypt$16384$8$1$Z7ALSHX+FXe1wifo6BVy9g==$aF4QLf08QWSzJtDnzucQn4Jvr+IFQHPfY2WVqCz4IoQ=";

export async function createUser(db: Database, name: string) {
  const [user] = await db
    .insert(users)
    .values({
      name,
      email: `${name.toLowerCase().replace(/\s+/g, ".")}.${randomUUID().slice(0, 8)}@example.com`,
      passwordHash: PASSWORD_HASH,
    })
    .returning();
  return user!;
}

export function doc(...paragraphs: string[]): DocContent {
  return {
    type: "doc",
    content: paragraphs.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })),
  };
}
