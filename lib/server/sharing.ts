import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db/client";
import { documentShares, shareRole, users } from "@/lib/db/schema";

import { requireAccess, type Role } from "./access";
import { emailSchema } from "./auth";
import { AppError, badRequest } from "./errors";

export const shareInput = z.object({
  email: emailSchema,
  role: z.enum(shareRole.enumValues, { error: "Choose Editor or Viewer." }),
});

export const roleInput = z.object({ role: shareInput.shape.role });

export type AccessEntry = {
  user: { id: string; name: string; email: string };
  role: Role;
};

/** Everyone who can open the document, owner first. Anyone with access may see this list. */
export async function listAccess(db: Executor, userId: string, documentId: string): Promise<AccessEntry[]> {
  const { document } = await requireAccess(db, userId, documentId, "read");
  const [ownerRow] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, document.ownerId));
  const shared = await db
    .select({ user: { id: users.id, name: users.name, email: users.email }, role: documentShares.role })
    .from(documentShares)
    .innerJoin(users, eq(users.id, documentShares.userId))
    .where(eq(documentShares.documentId, documentId))
    .orderBy(asc(documentShares.createdAt));
  return [...(ownerRow ? [{ user: ownerRow, role: "owner" as const }] : []), ...shared];
}

/**
 * Grants access by email. Sharing with someone who already has access changes their role, so
 * the dialog never has to tell "added" from "updated" apart before calling.
 */
export async function shareDocument(
  db: Executor,
  actorId: string,
  documentId: string,
  input: z.infer<typeof shareInput>,
): Promise<{ entry: AccessEntry; created: boolean }> {
  const { document } = await requireAccess(db, actorId, documentId, "share");
  const [target] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);
  if (!target) {
    throw new AppError(
      404,
      "user_not_found",
      `No one with ${input.email} has an account yet. Ask them to sign up, then share again.`,
    );
  }
  if (target.id === document.ownerId) {
    throw badRequest(target.id === actorId ? "You already own this document." : `${target.name} owns this document.`);
  }
  const [existing] = await db
    .select({ role: documentShares.role })
    .from(documentShares)
    .where(and(eq(documentShares.documentId, documentId), eq(documentShares.userId, target.id)));
  await db
    .insert(documentShares)
    .values({ documentId, userId: target.id, role: input.role, createdBy: actorId })
    .onConflictDoUpdate({
      target: [documentShares.documentId, documentShares.userId],
      set: { role: input.role },
    });
  return { entry: { user: target, role: input.role }, created: !existing };
}

export async function changeRole(
  db: Executor,
  actorId: string,
  documentId: string,
  targetUserId: string,
  input: z.infer<typeof roleInput>,
): Promise<AccessEntry> {
  await requireAccess(db, actorId, documentId, "share");
  const [updated] = await db
    .update(documentShares)
    .set({ role: input.role })
    .where(and(eq(documentShares.documentId, documentId), eq(documentShares.userId, targetUserId)))
    .returning({ userId: documentShares.userId });
  if (!updated) throw new AppError(404, "share_not_found", "That person doesn't have access to this document.");
  const [user] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, targetUserId));
  return { user: user!, role: input.role };
}

/** The owner can remove anyone; anyone else can only remove themselves (leave). */
export async function removeAccess(
  db: Executor,
  actorId: string,
  documentId: string,
  targetUserId: string,
): Promise<void> {
  await requireAccess(db, actorId, documentId, actorId === targetUserId ? "read" : "share");
  const removed = await db
    .delete(documentShares)
    .where(and(eq(documentShares.documentId, documentId), eq(documentShares.userId, targetUserId)))
    .returning({ userId: documentShares.userId });
  if (removed.length === 0) {
    throw new AppError(404, "share_not_found", "That person doesn't have access to this document.");
  }
}
