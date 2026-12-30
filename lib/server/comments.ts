import { and, asc, count, eq, max, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";

import type { Database, Executor } from "@/lib/db/client";
import { comments, commentThreads, users } from "@/lib/db/schema";

import { isUuid, requireAccess } from "./access";
import { AppError, forbidden } from "./errors";

/**
 * Comment threads. A thread's anchor is a `comment` mark in the document content (see
 * lib/editor/comment-mark.ts); this table holds the conversation. The browser picks the
 * thread id, creates the thread here, then places the anchor, so both refer to one id.
 */
export const MAX_COMMENT_LENGTH = 2000;
export const MAX_QUOTE_LENGTH = 500;

const body = z
  .string()
  .trim()
  .min(1, "Write a comment first.")
  .max(MAX_COMMENT_LENGTH, `Keep comments under ${MAX_COMMENT_LENGTH} characters.`);

export const newThreadInput = z.object({
  threadId: z.uuid({ error: "The thread id is malformed." }),
  quote: z.string().trim().min(1, "Select some text to comment on.").transform((q) => q.slice(0, MAX_QUOTE_LENGTH)),
  body,
});
export const replyInput = z.object({ body });
export const resolveInput = z.object({ resolved: z.boolean() });

export type CommentView = {
  id: string;
  body: string;
  author: { id: string; name: string } | null;
  createdAt: string;
};

export type ThreadView = {
  id: string;
  quote: string;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: { name: string } | null;
  comments: CommentView[];
};

const threadNotFound = () => new AppError(404, "thread_not_found", "That comment thread no longer exists.");
const resolver = alias(users, "resolver");

export async function listThreads(db: Executor, userId: string, documentId: string): Promise<ThreadView[]> {
  await requireAccess(db, userId, documentId, "read");
  const [threads, rows] = await Promise.all([
    db
      .select({
        id: commentThreads.id,
        quote: commentThreads.quote,
        createdAt: commentThreads.createdAt,
        resolvedAt: commentThreads.resolvedAt,
        resolvedByName: resolver.name,
      })
      .from(commentThreads)
      .leftJoin(resolver, eq(resolver.id, commentThreads.resolvedBy))
      .where(eq(commentThreads.documentId, documentId))
      .orderBy(asc(commentThreads.createdAt)),
    db
      .select({
        id: comments.id,
        threadId: comments.threadId,
        body: comments.body,
        createdAt: comments.createdAt,
        authorId: users.id,
        authorName: users.name,
      })
      .from(comments)
      .innerJoin(commentThreads, eq(commentThreads.id, comments.threadId))
      .leftJoin(users, eq(users.id, comments.authorId))
      .where(eq(commentThreads.documentId, documentId))
      .orderBy(asc(comments.createdAt)),
  ]);
  return threads.map((thread) => ({
    id: thread.id,
    quote: thread.quote,
    createdAt: thread.createdAt.toISOString(),
    resolvedAt: thread.resolvedAt?.toISOString() ?? null,
    resolvedBy: thread.resolvedByName ? { name: thread.resolvedByName } : null,
    comments: rows
      .filter((row) => row.threadId === thread.id)
      .map((row) => ({
        id: row.id,
        body: row.body,
        author: row.authorId && row.authorName ? { id: row.authorId, name: row.authorName } : null,
        createdAt: row.createdAt.toISOString(),
      })),
  }));
}

export async function createThread(
  db: Database,
  userId: string,
  documentId: string,
  input: z.infer<typeof newThreadInput>,
): Promise<{ id: string }> {
  await requireAccess(db, userId, documentId, "comment");
  return db.transaction(async (tx) => {
    const [thread] = await tx
      .insert(commentThreads)
      .values({ id: input.threadId, documentId, quote: input.quote, createdBy: userId })
      .onConflictDoNothing()
      .returning({ id: commentThreads.id });
    if (!thread) throw new AppError(409, "thread_exists", "That comment thread already exists.");
    await tx.insert(comments).values({ threadId: thread.id, authorId: userId, body: input.body });
    return thread;
  });
}

async function threadInDocument(db: Executor, documentId: string, threadId: string) {
  if (!isUuid(threadId)) throw threadNotFound();
  const [thread] = await db
    .select({ id: commentThreads.id })
    .from(commentThreads)
    .where(and(eq(commentThreads.id, threadId), eq(commentThreads.documentId, documentId)));
  if (!thread) throw threadNotFound();
}

export async function reply(
  db: Executor,
  userId: string,
  documentId: string,
  threadId: string,
  input: z.infer<typeof replyInput>,
): Promise<{ id: string }> {
  await requireAccess(db, userId, documentId, "comment");
  await threadInDocument(db, documentId, threadId);
  const [row] = await db.insert(comments).values({ threadId, authorId: userId, body: input.body }).returning({ id: comments.id });
  await db.update(commentThreads).set({ updatedAt: sql`now()` }).where(eq(commentThreads.id, threadId));
  return row!;
}

export async function setResolved(
  db: Executor,
  userId: string,
  documentId: string,
  threadId: string,
  resolved: boolean,
): Promise<void> {
  await requireAccess(db, userId, documentId, "comment");
  await threadInDocument(db, documentId, threadId);
  await db
    .update(commentThreads)
    .set({
      resolvedAt: resolved ? sql`now()` : null,
      resolvedBy: resolved ? userId : null,
      updatedAt: sql`now()`,
    })
    .where(eq(commentThreads.id, threadId));
}

/** People can delete their own comments. A thread with none left goes too. */
export async function deleteComment(
  db: Database,
  userId: string,
  documentId: string,
  threadId: string,
  commentId: string,
): Promise<void> {
  await requireAccess(db, userId, documentId, "comment");
  await threadInDocument(db, documentId, threadId);
  if (!isUuid(commentId)) throw new AppError(404, "comment_not_found", "That comment no longer exists.");
  await db.transaction(async (tx) => {
    const [comment] = await tx
      .select({ authorId: comments.authorId })
      .from(comments)
      .where(and(eq(comments.id, commentId), eq(comments.threadId, threadId)));
    if (!comment) throw new AppError(404, "comment_not_found", "That comment no longer exists.");
    if (comment.authorId !== userId) throw forbidden("You can only delete your own comments.");
    await tx.delete(comments).where(eq(comments.id, commentId));
    const [left] = await tx.select({ n: count() }).from(comments).where(eq(comments.threadId, threadId));
    if ((left?.n ?? 0) === 0) await tx.delete(commentThreads).where(eq(commentThreads.id, threadId));
    else await tx.update(commentThreads).set({ updatedAt: sql`now()` }).where(eq(commentThreads.id, threadId));
  });
}

/**
 * A short fingerprint of the document's comments, sent with each presence check-in. When it
 * changes, open editors fetch the threads again; otherwise they don't.
 */
export async function commentsStamp(db: Executor, documentId: string): Promise<string> {
  const [row] = await db
    .select({ threads: count(commentThreads.id), latest: max(commentThreads.updatedAt) })
    .from(commentThreads)
    .where(eq(commentThreads.documentId, documentId));
  return `${row?.threads ?? 0}:${row?.latest ? new Date(row.latest).toISOString() : "-"}`;
}
