import { and, eq } from "drizzle-orm";

import type { Executor } from "@/lib/db/client";
import { type Document, documents, documentShares, type ShareRole } from "@/lib/db/schema";

import { documentNotFound, forbidden } from "./errors";

/**
 * Every permission in the product is in this file. Routes and services ask `requireAccess`;
 * nothing else compares roles.
 */
export type Role = "owner" | ShareRole;

export type Action =
  | "read" // open, export, see who has access, see history
  | "edit" // change content, rename, restore a version
  | "share" // add people, change their role, remove them
  | "delete";

const ALLOWED: Record<Action, readonly Role[]> = {
  read: ["owner", "editor", "viewer"],
  edit: ["owner", "editor"],
  share: ["owner"],
  delete: ["owner"],
};

export function can(role: Role, action: Action): boolean {
  return ALLOWED[action].includes(role);
}

const DENIED: Record<Exclude<Action, "read">, string> = {
  edit: "You can view this document but not edit it. Ask the owner for edit access.",
  share: "Only the owner can change who has access to this document.",
  delete: "Only the owner can delete this document.",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The caller's role on a document, or null when they have none or it does not exist. */
export async function resolveAccess(
  db: Executor,
  userId: string,
  documentId: string,
): Promise<{ document: Document; role: Role } | null> {
  if (!UUID.test(documentId)) return null;
  const [row] = await db
    .select({ document: documents, shareRole: documentShares.role })
    .from(documents)
    .leftJoin(
      documentShares,
      and(eq(documentShares.documentId, documents.id), eq(documentShares.userId, userId)),
    )
    .where(eq(documents.id, documentId))
    .limit(1);
  if (!row) return null;
  if (row.document.ownerId === userId) return { document: row.document, role: "owner" };
  if (row.shareRole) return { document: row.document, role: row.shareRole };
  return null;
}

/**
 * Throws 404 when the caller has no access at all (never 403, which would confirm the
 * document exists) and 403 when they can see it but not do this.
 */
export async function requireAccess(
  db: Executor,
  userId: string,
  documentId: string,
  action: Action,
): Promise<{ document: Document; role: Role }> {
  const access = await resolveAccess(db, userId, documentId);
  if (!access) throw documentNotFound();
  if (!can(access.role, action)) throw forbidden(DENIED[action as Exclude<Action, "read">]);
  return access;
}

export function isUuid(value: string): boolean {
  return UUID.test(value);
}
