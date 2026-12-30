import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";

import type { Database } from "@/lib/db/client";
import { documentVersions } from "@/lib/db/schema";
import {
  type ConflictDetails,
  createDocument,
  DEFAULT_TITLE,
  getDocument,
  listDocuments,
  renameDocument,
  saveContent,
} from "@/lib/server/documents";
import { AppError } from "@/lib/server/errors";
import { shareDocument } from "@/lib/server/sharing";
import { getVersion, listVersions, restoreVersion } from "@/lib/server/versions";

import { createUser, doc, testDatabase } from "./support/db";

let db: Database;
beforeAll(async () => {
  db = await testDatabase();
});

async function rejection(promise: Promise<unknown>): Promise<AppError> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(error instanceof AppError)) throw new Error(`Expected an AppError, got ${String(error)}`);
  return error;
}

describe("creating and listing", () => {
  it("separates documents I own from documents shared with me, with my role", async () => {
    const ava = await createUser(db, "Ava");
    const ben = await createUser(db, "Ben");
    const mine = await createDocument(db, ava.id, { title: "Mine" });
    const theirs = await createDocument(db, ben.id, { title: "Theirs" });
    await shareDocument(db, ben.id, theirs.id, { email: ava.email, role: "viewer" });

    const { owned, shared } = await listDocuments(db, ava.id);
    expect(owned.map((d) => [d.id, d.role])).toEqual([[mine.id, "owner"]]);
    expect(shared.map((d) => [d.id, d.role, d.owner.name])).toEqual([[theirs.id, "viewer", "Ben"]]);
  });

  it("names a document with a blank title 'Untitled document' and tidies whitespace", async () => {
    const ava = await createUser(db, "Ava");
    const { id } = await createDocument(db, ava.id, { title: "   " });
    expect((await getDocument(db, ava.id, id)).title).toBe(DEFAULT_TITLE);
    expect((await renameDocument(db, ava.id, id, "  Q1   plan ")).title).toBe("Q1 plan");
  });

  it("refuses a title over 200 characters", async () => {
    const ava = await createUser(db, "Ava");
    const { id } = await createDocument(db, ava.id);
    expect((await rejection(renameDocument(db, ava.id, id, "x".repeat(201)))).status).toBe(400);
  });
});

describe("saving", () => {
  it("keeps formatting exactly as saved", async () => {
    const ava = await createUser(db, "Ava");
    const { id } = await createDocument(db, ava.id);
    const content = {
      type: "doc" as const,
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Goals" }] },
        {
          type: "paragraph",
          content: [
            { type: "text", marks: [{ type: "bold" }], text: "Bold" },
            { type: "text", text: " " },
            { type: "text", marks: [{ type: "italic" }, { type: "underline" }], text: "both" },
          ],
        },
        {
          type: "orderedList",
          attrs: { start: 1, type: null },
          content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "First" }] }] }],
        },
      ],
    };
    await saveContent(db, ava.id, id, { content, baseRevision: 1 });
    const saved = await getDocument(db, ava.id, id);
    expect(saved.content).toEqual(content);
    expect(saved.excerpt).toBe("Bold both · First"); // headings are left out of excerpts
  });

  it("moves the revision forward by one on each save", async () => {
    const ava = await createUser(db, "Ava");
    const { id } = await createDocument(db, ava.id);
    expect((await saveContent(db, ava.id, id, { content: doc("a"), baseRevision: 1 })).revision).toBe(2);
    expect((await saveContent(db, ava.id, id, { content: doc("ab"), baseRevision: 2 })).revision).toBe(3);
  });

  it("refuses a stale save with 409 and returns the newer content, without overwriting it", async () => {
    const ava = await createUser(db, "Ava");
    const ben = await createUser(db, "Ben");
    const { id } = await createDocument(db, ava.id, { content: doc("start") });
    await shareDocument(db, ava.id, id, { email: ben.email, role: "editor" });

    // Both opened revision 1. Ben saves first.
    await saveContent(db, ben.id, id, { content: doc("Ben's text"), baseRevision: 1 });
    const error = await rejection(saveContent(db, ava.id, id, { content: doc("Ava's text"), baseRevision: 1 }));

    expect(error.status).toBe(409);
    expect(error.message).toBe("Ben saved changes while you were editing.");
    const details = error.details as ConflictDetails;
    expect(details.revision).toBe(2);
    expect(details.content).toEqual(doc("Ben's text"));
    expect(details.updatedBy).toEqual({ name: "Ben" });
    expect((await getDocument(db, ava.id, id)).content).toEqual(doc("Ben's text"));

    // Choosing to keep her version is a save based on the revision she was shown.
    await saveContent(db, ava.id, id, { content: doc("Ava's text"), baseRevision: details.revision });
    expect((await getDocument(db, ava.id, id)).content).toEqual(doc("Ava's text"));
  });

  it("lets only one of two simultaneous saves from the same revision win", async () => {
    const ava = await createUser(db, "Ava");
    const { id } = await createDocument(db, ava.id);
    const results = await Promise.allSettled([
      saveContent(db, ava.id, id, { content: doc("tab one"), baseRevision: 1 }),
      saveContent(db, ava.id, id, { content: doc("tab two"), baseRevision: 1 }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const failed = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect((failed.reason as AppError).status).toBe(409);
  });

  it("does not let a rename conflict with someone's edits", async () => {
    const ava = await createUser(db, "Ava");
    const { id } = await createDocument(db, ava.id);
    await renameDocument(db, ava.id, id, "Renamed");
    expect((await saveContent(db, ava.id, id, { content: doc("x"), baseRevision: 1 })).revision).toBe(2);
  });

  it.each([
    ["an unknown node", { type: "doc", content: [{ type: "script", text: "alert(1)" }] }],
    ["text directly in the document", { type: "doc", content: [{ type: "text", text: "loose" }] }],
    ["a javascript: link", {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] }],
    }],
    ["something that isn't a document", "<p>hello</p>"],
  ])("refuses %s with 400", async (_, content) => {
    const ava = await createUser(db, "Ava");
    const { id } = await createDocument(db, ava.id);
    expect((await rejection(saveContent(db, ava.id, id, { content, baseRevision: 1 }))).status).toBe(400);
  });
});

describe("version history", () => {
  it("folds one person's edits within ten minutes into one version", async () => {
    const ava = await createUser(db, "Ava");
    const { id } = await createDocument(db, ava.id);
    for (const [i, text] of ["a", "ab", "abc"].entries()) {
      await saveContent(db, ava.id, id, { content: doc(text), baseRevision: i + 1 });
    }
    const versions = await listVersions(db, ava.id, id);
    expect(versions).toHaveLength(1);
    expect(versions[0]).toMatchObject({ revision: 4, reason: "edit", author: { name: "Ava" } });
    expect((await getVersion(db, ava.id, id, versions[0]!.id)).content).toEqual(doc("abc"));
  });

  it("starts a new version when someone else edits, or after ten minutes", async () => {
    const ava = await createUser(db, "Ava");
    const ben = await createUser(db, "Ben");
    const { id } = await createDocument(db, ava.id);
    await shareDocument(db, ava.id, id, { email: ben.email, role: "editor" });

    await saveContent(db, ava.id, id, { content: doc("Ava 1"), baseRevision: 1 });
    await saveContent(db, ben.id, id, { content: doc("Ben 1"), baseRevision: 2 });
    // Ava's earlier session is no longer the newest entry, so she starts a new one.
    await saveContent(db, ava.id, id, { content: doc("Ava 2"), baseRevision: 3 });
    expect((await listVersions(db, ava.id, id)).map((v) => v.author?.name)).toEqual(["Ava", "Ben", "Ava"]);

    // Age the newest session past the window.
    await db
      .update(documentVersions)
      .set({ createdAt: sql`now() - interval '11 minutes'` })
      .where(eq(documentVersions.documentId, id));
    await saveContent(db, ava.id, id, { content: doc("Ava 3"), baseRevision: 4 });
    expect(await listVersions(db, ava.id, id)).toHaveLength(4);
  });

  it("restores an old version as a new revision, and the restore can be undone", async () => {
    const ava = await createUser(db, "Ava");
    const { id } = await createDocument(db, ava.id);
    await saveContent(db, ava.id, id, { content: doc("first draft"), baseRevision: 1 });
    await db.update(documentVersions).set({ createdAt: sql`now() - interval '11 minutes'` });
    await saveContent(db, ava.id, id, { content: doc("second draft"), baseRevision: 2 });

    const [second, first] = await listVersions(db, ava.id, id);
    const restored = await restoreVersion(db, ava.id, id, first!.id);
    expect(restored.revision).toBe(4);
    expect((await getDocument(db, ava.id, id)).content).toEqual(doc("first draft"));

    const history = await listVersions(db, ava.id, id);
    expect(history.map((v) => v.reason)).toEqual(["restore", "edit", "edit"]);
    // The draft that was replaced is still there to go back to.
    expect((await getVersion(db, ava.id, id, second!.id)).content).toEqual(doc("second draft"));
  });

  it("records an import as the first version, with the file name", async () => {
    const ava = await createUser(db, "Ava");
    const { id } = await createDocument(db, ava.id, { title: "Notes", content: doc("hi"), importedFrom: "notes.md" });
    expect(await listVersions(db, ava.id, id)).toEqual([
      expect.objectContaining({ reason: "import", detail: "notes.md", revision: 1 }),
    ]);
  });

  it("does not return a version through another document's id", async () => {
    const ava = await createUser(db, "Ava");
    const a = await createDocument(db, ava.id, { content: doc("a"), importedFrom: "a.md" });
    const b = await createDocument(db, ava.id);
    const [version] = await listVersions(db, ava.id, a.id);
    expect((await rejection(getVersion(db, ava.id, b.id, version!.id))).status).toBe(404);
  });
});
