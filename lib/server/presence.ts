import { and, eq, gt, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";

import type { Executor } from "@/lib/db/client";
import { documents, presence, presenceMode, type PresenceMode, users } from "@/lib/db/schema";

import { PRESENCE_TIMEOUT_SECONDS } from "@/lib/presence-timing";

import { can, requireAccess } from "./access";
import { commentsStamp } from "./comments";

/**
 * Presence without a socket: each open editor checks in every few seconds. The same request
 * returns the document's revision, so an idle editor learns about other people's saves and
 * reloads them. A WebSocket would cut the delay from seconds to milliseconds; for documents
 * that are edited one person at a time, seconds are enough, and polling runs on any host.
 */
export { HEARTBEAT_SECONDS, PRESENCE_TIMEOUT_SECONDS } from "@/lib/presence-timing";

export const heartbeatInput = z.object({ mode: z.enum(presenceMode.enumValues) });

export type Collaborator = { id: string; name: string; mode: PresenceMode };

export type PresenceSnapshot = {
  people: Collaborator[];
  revision: number;
  title: string;
  updatedAt: string;
  updatedBy: { name: string } | null;
  /** Changes whenever a comment is added, resolved or removed. */
  comments: string;
};

const editor = alias(users, "editor");

export async function heartbeat(
  db: Executor,
  userId: string,
  documentId: string,
  input: z.infer<typeof heartbeatInput>,
): Promise<PresenceSnapshot> {
  const { role } = await requireAccess(db, userId, documentId, "read");
  const mode: PresenceMode = can(role, "edit") ? input.mode : "viewing";
  await db
    .insert(presence)
    .values({ documentId, userId, mode })
    .onConflictDoUpdate({
      target: [presence.documentId, presence.userId],
      set: { mode, lastSeenAt: sql`now()` },
    });
  const [people, [doc], stamp] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, mode: presence.mode })
      .from(presence)
      .innerJoin(users, eq(users.id, presence.userId))
      .where(
        and(
          eq(presence.documentId, documentId),
          ne(presence.userId, userId),
          gt(presence.lastSeenAt, sql`now() - make_interval(secs => ${PRESENCE_TIMEOUT_SECONDS})`),
        ),
      )
      .orderBy(users.name),
    db
      .select({
        revision: documents.revision,
        title: documents.title,
        updatedAt: documents.updatedAt,
        updatedByName: editor.name,
      })
      .from(documents)
      .leftJoin(editor, eq(editor.id, documents.updatedBy))
      .where(eq(documents.id, documentId)),
    commentsStamp(db, documentId),
  ]);
  return {
    people,
    revision: doc!.revision,
    title: doc!.title,
    updatedAt: doc!.updatedAt.toISOString(),
    updatedBy: doc!.updatedByName ? { name: doc!.updatedByName } : null,
    comments: stamp,
  };
}

/** Called when the editor closes, so others see the person leave at once. */
export async function leave(db: Executor, userId: string, documentId: string): Promise<void> {
  await db.delete(presence).where(and(eq(presence.documentId, documentId), eq(presence.userId, userId)));
}
