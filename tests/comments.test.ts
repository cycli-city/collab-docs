import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import type { Database } from "@/lib/db/client";
import { anchoredThreadIds, ContentError, parseContent } from "@/lib/editor/content";
import { jsonToMarkdown } from "@/lib/editor/markdown";
import {
  commentsStamp,
  createThread,
  deleteComment,
  listThreads,
  newThreadInput,
  reply,
  setResolved,
} from "@/lib/server/comments";
import { createDocument, getDocument, saveContent } from "@/lib/server/documents";
import { AppError } from "@/lib/server/errors";
import { convertFile } from "@/lib/server/import";
import { shareDocument } from "@/lib/server/sharing";

import { createUser, testDatabase } from "./support/db";

let db: Database;
beforeAll(async () => {
  db = await testDatabase();
});

/** A paragraph with "commented words" anchored to a thread. */
function anchored(threadId: string) {
  return {
    type: "doc" as const,
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Some " },
          { type: "text", text: "commented words", marks: [{ type: "comment", attrs: { threadId } }] },
          { type: "text", text: " here." },
        ],
      },
    ],
  };
}

async function failure(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AppError) return { status: error.status, message: error.message };
    throw error;
  }
  throw new Error("Expected the call to fail");
}

async function setup() {
  const ava = await createUser(db, "Ava");
  const ben = await createUser(db, "Ben");
  const { id } = await createDocument(db, ava.id, { title: "Brief" });
  await shareDocument(db, ava.id, id, { email: ben.email, role: "editor" });
  return { ava, ben, id };
}

describe("comment threads", () => {
  it("starts a thread on the selected words and keeps the anchor in the content", async () => {
    const { ava, ben, id } = await setup();
    const threadId = randomUUID();
    await createThread(db, ava.id, id, { threadId, quote: "commented words", body: "Is this right?" });
    await saveContent(db, ava.id, id, { content: anchored(threadId), baseRevision: 1 });

    const [thread] = await listThreads(db, ben.id, id);
    expect(thread).toMatchObject({ id: threadId, quote: "commented words", resolvedAt: null });
    expect(thread!.comments.map((c) => [c.author?.name, c.body])).toEqual([["Ava", "Is this right?"]]);
    expect(anchoredThreadIds((await getDocument(db, ben.id, id)).content)).toEqual([threadId]);
  });

  it("collects replies in order, and resolves and reopens", async () => {
    const { ava, ben, id } = await setup();
    const threadId = randomUUID();
    await createThread(db, ava.id, id, { threadId, quote: "x", body: "First" });
    await reply(db, ben.id, id, threadId, { body: "Second" });
    await reply(db, ava.id, id, threadId, { body: "Third" });
    await setResolved(db, ben.id, id, threadId, true);

    let [thread] = await listThreads(db, ava.id, id);
    expect(thread!.comments.map((c) => c.body)).toEqual(["First", "Second", "Third"]);
    expect(thread!.resolvedBy).toEqual({ name: "Ben" });
    expect(thread!.resolvedAt).not.toBeNull();

    await setResolved(db, ava.id, id, threadId, false);
    [thread] = await listThreads(db, ava.id, id);
    expect(thread).toMatchObject({ resolvedAt: null, resolvedBy: null });
  });

  it("lets people delete only their own comments, and removes an emptied thread", async () => {
    const { ava, ben, id } = await setup();
    const threadId = randomUUID();
    await createThread(db, ava.id, id, { threadId, quote: "x", body: "Mine" });
    const { id: bens } = await reply(db, ben.id, id, threadId, { body: "Ben's" });
    const [thread] = await listThreads(db, ava.id, id);
    const avas = thread!.comments[0]!.id;

    expect(await failure(deleteComment(db, ava.id, id, threadId, bens))).toEqual({
      status: 403,
      message: "You can only delete your own comments.",
    });
    await deleteComment(db, ben.id, id, threadId, bens);
    expect((await listThreads(db, ava.id, id))[0]!.comments).toHaveLength(1);
    await deleteComment(db, ava.id, id, threadId, avas);
    expect(await listThreads(db, ava.id, id)).toEqual([]);
  });

  it("keeps a thread whose text was deleted, so the conversation isn't lost", async () => {
    const { ava, id } = await setup();
    const threadId = randomUUID();
    await createThread(db, ava.id, id, { threadId, quote: "commented words", body: "Keep?" });
    await saveContent(db, ava.id, id, { content: anchored(threadId), baseRevision: 1 });
    await saveContent(db, ava.id, id, {
      content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Rewritten." }] }] },
      baseRevision: 2,
    });
    expect(anchoredThreadIds((await getDocument(db, ava.id, id)).content)).toEqual([]);
    expect((await listThreads(db, ava.id, id)).map((t) => t.quote)).toEqual(["commented words"]);
  });

  it("refuses a thread id from another document, and a repeated one", async () => {
    const { ava, id } = await setup();
    const other = await createDocument(db, ava.id, { title: "Other" });
    const threadId = randomUUID();
    await createThread(db, ava.id, other.id, { threadId, quote: "x", body: "Elsewhere" });
    expect((await failure(reply(db, ava.id, id, threadId, { body: "Sneaky" }))).status).toBe(404);
    expect((await failure(setResolved(db, ava.id, id, threadId, true))).status).toBe(404);
    expect((await failure(createThread(db, ava.id, other.id, { threadId, quote: "x", body: "Again" }))).status).toBe(409);
  });

  it("changes the check-in fingerprint whenever comments change, and only then", async () => {
    const { ava, ben, id } = await setup();
    const before = await commentsStamp(db, id);
    expect(await commentsStamp(db, id)).toBe(before);
    const threadId = randomUUID();
    await createThread(db, ava.id, id, { threadId, quote: "x", body: "One" });
    const afterThread = await commentsStamp(db, id);
    expect(afterThread).not.toBe(before);
    await new Promise((r) => setTimeout(r, 5));
    await reply(db, ben.id, id, threadId, { body: "Two" });
    expect(await commentsStamp(db, id)).not.toBe(afterThread);
  });

  it.each([
    [{ threadId: "nope", quote: "x", body: "Hi" }, "The thread id is malformed."],
    [{ threadId: randomUUID(), quote: "  ", body: "Hi" }, "Select some text to comment on."],
    [{ threadId: randomUUID(), quote: "x", body: "   " }, "Write a comment first."],
    [{ threadId: randomUUID(), quote: "x", body: "a".repeat(2001) }, "Keep comments under 2000 characters."],
  ])("validates new threads: %j", (input, message) => {
    expect(newThreadInput.safeParse(input).error?.issues[0]?.message).toBe(message);
  });
});

describe("comment anchors in content", () => {
  it("refuses an anchor whose thread id is malformed", () => {
    const bad = anchored("not-a-uuid");
    expect(() => parseContent(bad)).toThrow(ContentError);
  });

  it("are left out of Markdown exports", () => {
    expect(jsonToMarkdown(parseContent(anchored(randomUUID())))).toBe("Some commented words here.\n");
  });

  it("can't be brought in by an imported file", async () => {
    const { content } = await convertFile({
      name: "x.md",
      bytes: new TextEncoder().encode(`Hello <span data-thread-id="${randomUUID()}">there</span>`),
    });
    expect(anchoredThreadIds(content)).toEqual([]);
  });
});
