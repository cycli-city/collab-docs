import { and, count, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";

import type { Database, Executor } from "@/lib/db/client";
import { commentThreads, documents, documentShares, documentVersions, users } from "@/lib/db/schema";
import { ContentError, type DocContent, EMPTY_DOC, excerptOf, parseContent } from "@/lib/editor/content";

import { requireAccess, type Role } from "./access";
import { AppError, badRequest } from "./errors";

export const DEFAULT_TITLE = "Untitled document";
export const MAX_TITLE_LENGTH = 200;

/** Edits by one person within this window are one entry in version history. */
export const VERSION_SESSION_MINUTES = 10;

export const titleSchema = z
  .string()
  .max(MAX_TITLE_LENGTH, `Use ${MAX_TITLE_LENGTH} characters or fewer.`)
  .transform((title) => title.replace(/\s+/g, " ").trim() || DEFAULT_TITLE);

export const saveInput = z.object({
  content: z.unknown(),
  /** The revision the editor's content was based on. */
  baseRevision: z.number().int().positive(),
});

export type Person = { id: string; name: string; email: string };

export type DocumentSummary = {
  id: string;
  title: string;
  excerpt: string;
  role: Role;
  owner: Person;
  updatedAt: string;
  updatedBy: { name: string } | null;
};

export type DocumentDetail = DocumentSummary & { content: DocContent; revision: number };

/** What the home page shows on each sheet: who's on it and what's waiting. */
export type DocumentCard = DocumentSummary & {
  people: { id: string; name: string }[];
  openComments: number;
};

/** What a save conflict tells the editor, so the person can choose what to keep. */
export type ConflictDetails = {
  revision: number;
  content: DocContent;
  updatedAt: string;
  updatedBy: { name: string } | null;
};

const owner = alias(users, "owner");
const editor = alias(users, "editor");

const summaryColumns = {
  id: documents.id,
  title: documents.title,
  excerpt: documents.excerpt,
  updatedAt: documents.updatedAt,
  owner: { id: owner.id, name: owner.name, email: owner.email },
  updatedByName: editor.name,
};

function toSummary(
  row: {
    id: string;
    title: string;
    excerpt: string;
    updatedAt: Date;
    owner: Person;
    updatedByName: string | null;
  },
  role: Role,
): DocumentSummary {
  return {
    id: row.id,
    title: row.title,
    excerpt: row.excerpt,
    role,
    owner: row.owner,
    updatedAt: row.updatedAt.toISOString(),
    updatedBy: row.updatedByName ? { name: row.updatedByName } : null,
  };
}

/** The two lists on the home page. Shared documents keep the role they were shared with. */
export async function listDocuments(
  db: Executor,
  userId: string,
): Promise<{ owned: DocumentCard[]; shared: DocumentCard[] }> {
  const [ownedRows, sharedRows] = await Promise.all([
    db
      .select(summaryColumns)
      .from(documents)
      .innerJoin(owner, eq(owner.id, documents.ownerId))
      .leftJoin(editor, eq(editor.id, documents.updatedBy))
      .where(eq(documents.ownerId, userId))
      .orderBy(desc(documents.updatedAt)),
    db
      .select({ ...summaryColumns, role: documentShares.role })
      .from(documentShares)
      .innerJoin(documents, eq(documents.id, documentShares.documentId))
      .innerJoin(owner, eq(owner.id, documents.ownerId))
      .leftJoin(editor, eq(editor.id, documents.updatedBy))
      .where(eq(documentShares.userId, userId))
      .orderBy(desc(documents.updatedAt)),
  ]);
  const ids = [...ownedRows, ...sharedRows].map((row) => row.id);
  const [shareRows, commentRows] = ids.length
    ? await Promise.all([
        db
          .select({ documentId: documentShares.documentId, id: users.id, name: users.name })
          .from(documentShares)
          .innerJoin(users, eq(users.id, documentShares.userId))
          .where(inArray(documentShares.documentId, ids))
          .orderBy(documentShares.createdAt),
        db
          .select({ documentId: commentThreads.documentId, n: count() })
          .from(commentThreads)
          .where(and(inArray(commentThreads.documentId, ids), isNull(commentThreads.resolvedAt)))
          .groupBy(commentThreads.documentId),
      ])
    : [[], []];
  const card = (summary: DocumentSummary): DocumentCard => ({
    ...summary,
    people: [
      { id: summary.owner.id, name: summary.owner.name },
      ...shareRows.filter((r) => r.documentId === summary.id).map(({ id, name }) => ({ id, name })),
    ],
    openComments: commentRows.find((r) => r.documentId === summary.id)?.n ?? 0,
  });
  return {
    owned: ownedRows.map((row) => card(toSummary(row, "owner"))),
    shared: sharedRows.map((row) => card(toSummary(row, row.role))),
  };
}

export async function getDocument(db: Executor, userId: string, id: string): Promise<DocumentDetail> {
  const { role } = await requireAccess(db, userId, id, "read");
  const [row] = await db
    .select({ ...summaryColumns, content: documents.content, revision: documents.revision })
    .from(documents)
    .innerJoin(owner, eq(owner.id, documents.ownerId))
    .leftJoin(editor, eq(editor.id, documents.updatedBy))
    .where(eq(documents.id, id))
    .limit(1);
  if (!row) throw new AppError(404, "not_found", "This document no longer exists.");
  return { ...toSummary(row, role), content: row.content, revision: row.revision };
}

export async function createDocument(
  db: Database,
  userId: string,
  input: { title?: string; content?: unknown; importedFrom?: string } = {},
): Promise<{ id: string }> {
  const title = titleSchema.parse(input.title ?? "");
  const content = input.content === undefined ? EMPTY_DOC : toContent(input.content);
  return db.transaction(async (tx) => {
    const [doc] = await tx
      .insert(documents)
      .values({ ownerId: userId, title, content, excerpt: excerptOf(content), updatedBy: userId })
      .returning({ id: documents.id, revision: documents.revision });
    if (!doc) throw new Error("Insert returned no row");
    // A blank document has nothing worth restoring; an import does.
    if (input.importedFrom) {
      await tx.insert(documentVersions).values({
        documentId: doc.id,
        revision: doc.revision,
        title,
        content,
        reason: "import",
        detail: input.importedFrom,
        createdBy: userId,
      });
    }
    return { id: doc.id };
  });
}

export async function renameDocument(
  db: Executor,
  userId: string,
  id: string,
  rawTitle: unknown,
): Promise<{ title: string; updatedAt: string }> {
  await requireAccess(db, userId, id, "edit");
  const parsed = titleSchema.safeParse(rawTitle);
  if (!parsed.success) throw badRequest(parsed.error.issues[0]?.message ?? "Invalid title.");
  // A rename is not a content change, so it doesn't move the revision or conflict with edits.
  const [row] = await db
    .update(documents)
    .set({ title: parsed.data, updatedAt: sql`now()`, updatedBy: userId })
    .where(eq(documents.id, id))
    .returning({ updatedAt: documents.updatedAt });
  return { title: parsed.data, updatedAt: row!.updatedAt.toISOString() };
}

/**
 * Saves content only if nobody else saved since `baseRevision`. Otherwise throws 409 with the
 * newer content, so the editor can show what changed instead of overwriting it.
 *
 * Every save also lands in version history, folded into the person's current editing session,
 * so the newest version is always the current content and a restore can never lose work.
 */
export async function saveContent(
  db: Database,
  userId: string,
  id: string,
  input: z.infer<typeof saveInput>,
): Promise<{ revision: number; updatedAt: string }> {
  const content = toContent(input.content);
  return db.transaction(async (tx) => {
    const { document } = await requireAccess(tx, userId, id, "edit");
    const [saved] = await tx
      .update(documents)
      .set({
        content,
        excerpt: excerptOf(content),
        revision: sql`${documents.revision} + 1`,
        updatedAt: sql`now()`,
        updatedBy: userId,
      })
      .where(and(eq(documents.id, id), eq(documents.revision, input.baseRevision)))
      .returning({ revision: documents.revision, updatedAt: documents.updatedAt });
    if (!saved) throw await conflict(tx, id);
    await recordVersion(tx, {
      documentId: id,
      userId,
      revision: saved.revision,
      title: document.title,
      content,
    });
    return { revision: saved.revision, updatedAt: saved.updatedAt.toISOString() };
  });
}

async function recordVersion(
  tx: Executor,
  v: { documentId: string; userId: string; revision: number; title: string; content: DocContent },
) {
  const [session] = await tx
    .select({ id: documentVersions.id })
    .from(documentVersions)
    .where(
      and(
        eq(documentVersions.documentId, v.documentId),
        eq(documentVersions.reason, "edit"),
        eq(documentVersions.createdBy, v.userId),
        gt(documentVersions.createdAt, sql`now() - make_interval(mins => ${VERSION_SESSION_MINUTES})`),
      ),
    )
    .orderBy(desc(documentVersions.updatedAt))
    .limit(1);
  // Only fold into the session if it is still the newest entry, so another person's edits
  // in between keep their own place in history.
  const [newest] = await tx
    .select({ id: documentVersions.id })
    .from(documentVersions)
    .where(eq(documentVersions.documentId, v.documentId))
    .orderBy(desc(documentVersions.updatedAt))
    .limit(1);
  if (session && newest?.id === session.id) {
    await tx
      .update(documentVersions)
      .set({ revision: v.revision, title: v.title, content: v.content, updatedAt: sql`now()` })
      .where(eq(documentVersions.id, session.id));
  } else {
    await tx.insert(documentVersions).values({
      documentId: v.documentId,
      revision: v.revision,
      title: v.title,
      content: v.content,
      reason: "edit",
      createdBy: v.userId,
    });
  }
}

async function conflict(tx: Executor, id: string): Promise<AppError> {
  const [current] = await tx
    .select({
      revision: documents.revision,
      content: documents.content,
      updatedAt: documents.updatedAt,
      updatedByName: editor.name,
    })
    .from(documents)
    .leftJoin(editor, eq(editor.id, documents.updatedBy))
    .where(eq(documents.id, id))
    .limit(1);
  if (!current) return new AppError(404, "not_found", "This document no longer exists.");
  const details: ConflictDetails = {
    revision: current.revision,
    content: current.content,
    updatedAt: current.updatedAt.toISOString(),
    updatedBy: current.updatedByName ? { name: current.updatedByName } : null,
  };
  const who = current.updatedByName ?? "Someone";
  return new AppError(409, "conflict", `${who} saved changes while you were editing.`, details);
}

export async function deleteDocument(db: Executor, userId: string, id: string): Promise<void> {
  await requireAccess(db, userId, id, "delete");
  await db.delete(documents).where(eq(documents.id, id));
}

function toContent(input: unknown): DocContent {
  try {
    return parseContent(input);
  } catch (error) {
    if (error instanceof ContentError) throw badRequest(error.message);
    throw error;
  }
}
