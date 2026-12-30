import { and, desc, eq, sql } from "drizzle-orm";

import type { Database, Executor } from "@/lib/db/client";
import { documents, documentVersions, users } from "@/lib/db/schema";
import { type DocContent, excerptOf } from "@/lib/editor/content";

import { isUuid, requireAccess } from "./access";
import { AppError } from "./errors";

export type VersionSummary = {
  id: string;
  revision: number;
  title: string;
  reason: "edit" | "import" | "restore";
  detail: string | null;
  author: { name: string } | null;
  startedAt: string;
  savedAt: string;
};

const HISTORY_LIMIT = 100;

const versionNotFound = () => new AppError(404, "version_not_found", "That version no longer exists.");

const summaryColumns = {
  id: documentVersions.id,
  revision: documentVersions.revision,
  title: documentVersions.title,
  reason: documentVersions.reason,
  detail: documentVersions.detail,
  authorName: users.name,
  startedAt: documentVersions.createdAt,
  savedAt: documentVersions.updatedAt,
};

function toSummary(row: {
  id: string;
  revision: number;
  title: string;
  reason: VersionSummary["reason"];
  detail: string | null;
  authorName: string | null;
  startedAt: Date;
  savedAt: Date;
}): VersionSummary {
  return {
    id: row.id,
    revision: row.revision,
    title: row.title,
    reason: row.reason,
    detail: row.detail,
    author: row.authorName ? { name: row.authorName } : null,
    startedAt: row.startedAt.toISOString(),
    savedAt: row.savedAt.toISOString(),
  };
}

export async function listVersions(db: Executor, userId: string, documentId: string): Promise<VersionSummary[]> {
  await requireAccess(db, userId, documentId, "read");
  const rows = await db
    .select(summaryColumns)
    .from(documentVersions)
    .leftJoin(users, eq(users.id, documentVersions.createdBy))
    .where(eq(documentVersions.documentId, documentId))
    .orderBy(desc(documentVersions.updatedAt))
    .limit(HISTORY_LIMIT);
  return rows.map(toSummary);
}

export async function getVersion(
  db: Executor,
  userId: string,
  documentId: string,
  versionId: string,
): Promise<VersionSummary & { content: DocContent }> {
  await requireAccess(db, userId, documentId, "read");
  if (!isUuid(versionId)) throw versionNotFound();
  const [row] = await db
    .select({ ...summaryColumns, content: documentVersions.content })
    .from(documentVersions)
    .leftJoin(users, eq(users.id, documentVersions.createdBy))
    .where(and(eq(documentVersions.id, versionId), eq(documentVersions.documentId, documentId)))
    .limit(1);
  if (!row) throw versionNotFound();
  return { ...toSummary(row), content: row.content };
}

/**
 * Makes an old version current, as a new revision. The state being replaced is already the
 * newest version (every save writes one), so a restore can itself be undone from history.
 */
export async function restoreVersion(
  db: Database,
  userId: string,
  documentId: string,
  versionId: string,
): Promise<{ revision: number; content: DocContent }> {
  if (!isUuid(versionId)) throw versionNotFound();
  return db.transaction(async (tx) => {
    const { document } = await requireAccess(tx, userId, documentId, "edit");
    const [version] = await tx
      .select()
      .from(documentVersions)
      .where(and(eq(documentVersions.id, versionId), eq(documentVersions.documentId, documentId)))
      .limit(1);
    if (!version) throw versionNotFound();
    const [saved] = await tx
      .update(documents)
      .set({
        content: version.content,
        excerpt: excerptOf(version.content),
        revision: sql`${documents.revision} + 1`,
        updatedAt: sql`now()`,
        updatedBy: userId,
      })
      .where(eq(documents.id, documentId))
      .returning({ revision: documents.revision });
    if (!saved) throw new AppError(404, "not_found", "This document no longer exists.");
    await tx.insert(documentVersions).values({
      documentId,
      revision: saved.revision,
      title: document.title,
      content: version.content,
      reason: "restore",
      detail: version.updatedAt.toISOString(),
      createdBy: userId,
    });
    return { revision: saved.revision, content: version.content };
  });
}
