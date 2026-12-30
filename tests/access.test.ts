import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import type { Database } from "@/lib/db/client";
import { can, type Role } from "@/lib/server/access";
import {
  createDocument,
  deleteDocument,
  getDocument,
  renameDocument,
  saveContent,
} from "@/lib/server/documents";
import { AppError } from "@/lib/server/errors";
import { heartbeat } from "@/lib/server/presence";
import { createThread, listThreads, reply, setResolved } from "@/lib/server/comments";
import { changeRole, listAccess, removeAccess, shareDocument } from "@/lib/server/sharing";
import { listVersions, restoreVersion } from "@/lib/server/versions";

import { createUser, doc, testDatabase } from "./support/db";

/**
 * The whole permission model, checked through the real services and database: for each role,
 * every action either succeeds or fails with the status the API would return.
 */
type Actor = Role | "stranger";

let db: Database;
let people: Record<Actor, { id: string; email: string }>;

beforeAll(async () => {
  db = await testDatabase();
  people = {
    owner: await createUser(db, "Owner"),
    editor: await createUser(db, "Editor"),
    viewer: await createUser(db, "Viewer"),
    stranger: await createUser(db, "Stranger"),
  };
});

/** A new document per check, shared with the editor and the viewer, plus one more person. */
async function sharedDocument() {
  const { id } = await createDocument(db, people.owner.id, { title: "Plan", content: doc("v1") });
  await shareDocument(db, people.owner.id, id, { email: people.editor.email, role: "editor" });
  await shareDocument(db, people.owner.id, id, { email: people.viewer.email, role: "viewer" });
  const other = await createUser(db, "Other");
  await shareDocument(db, people.owner.id, id, { email: other.email, role: "viewer" });
  const { revision } = await getDocument(db, people.owner.id, id);
  return { id, revision, other };
}

async function statusOf(run: () => Promise<unknown>): Promise<number> {
  try {
    await run();
    return 200;
  } catch (error) {
    if (error instanceof AppError) return error.status;
    throw error;
  }
}

const actions: Record<string, (actor: string, d: Awaited<ReturnType<typeof sharedDocument>>) => Promise<unknown>> = {
  open: (a, d) => getDocument(db, a, d.id),
  "see who has access": (a, d) => listAccess(db, a, d.id),
  "see history": (a, d) => listVersions(db, a, d.id),
  "check in (presence)": (a, d) => heartbeat(db, a, d.id, { mode: "viewing" }),
  edit: (a, d) => saveContent(db, a, d.id, { content: doc("v2"), baseRevision: d.revision }),
  rename: (a, d) => renameDocument(db, a, d.id, "New name"),
  "restore a version": async (a, d) => {
    await saveContent(db, people.owner.id, d.id, { content: doc("v2"), baseRevision: d.revision });
    const [, older] = await listVersions(db, people.owner.id, d.id);
    return restoreVersion(db, a, d.id, (older ?? (await listVersions(db, people.owner.id, d.id))[0]!).id);
  },
  "read comments": (a, d) => listThreads(db, a, d.id),
  "start a comment thread": (a, d) => createThread(db, a, d.id, { threadId: randomUUID(), quote: "v1", body: "Hm?" }),
  "reply to a comment": async (a, d) => {
    const threadId = randomUUID();
    await createThread(db, people.owner.id, d.id, { threadId, quote: "v1", body: "Thoughts?" });
    return reply(db, a, d.id, threadId, { body: "Agreed" });
  },
  "resolve a thread": async (a, d) => {
    const threadId = randomUUID();
    await createThread(db, people.owner.id, d.id, { threadId, quote: "v1", body: "Fix this" });
    return setResolved(db, a, d.id, threadId, true);
  },
  share: (a, d) => shareDocument(db, a, d.id, { email: people.stranger.email, role: "viewer" }),
  "change someone's role": (a, d) => changeRole(db, a, d.id, d.other.id, { role: "editor" }),
  "remove someone": (a, d) => removeAccess(db, a, d.id, d.other.id),
  delete: (a, d) => deleteDocument(db, a, d.id),
};

// 200 = allowed, 403 = can see the document but not do this, 404 = can't tell it exists.
const expected: Record<string, Record<Actor, number>> = {
  open: { owner: 200, editor: 200, viewer: 200, stranger: 404 },
  "see who has access": { owner: 200, editor: 200, viewer: 200, stranger: 404 },
  "see history": { owner: 200, editor: 200, viewer: 200, stranger: 404 },
  "check in (presence)": { owner: 200, editor: 200, viewer: 200, stranger: 404 },
  edit: { owner: 200, editor: 200, viewer: 403, stranger: 404 },
  rename: { owner: 200, editor: 200, viewer: 403, stranger: 404 },
  "restore a version": { owner: 200, editor: 200, viewer: 403, stranger: 404 },
  "read comments": { owner: 200, editor: 200, viewer: 200, stranger: 404 },
  "start a comment thread": { owner: 200, editor: 200, viewer: 403, stranger: 404 },
  "reply to a comment": { owner: 200, editor: 200, viewer: 403, stranger: 404 },
  "resolve a thread": { owner: 200, editor: 200, viewer: 403, stranger: 404 },
  share: { owner: 200, editor: 403, viewer: 403, stranger: 404 },
  "change someone's role": { owner: 200, editor: 403, viewer: 403, stranger: 404 },
  "remove someone": { owner: 200, editor: 403, viewer: 403, stranger: 404 },
  delete: { owner: 200, editor: 403, viewer: 403, stranger: 404 },
};

describe.each(Object.keys(actions))("%s", (action) => {
  it.each(["owner", "editor", "viewer", "stranger"] as Actor[])("as %s", async (actor) => {
    const d = await sharedDocument();
    const status = await statusOf(() => actions[action]!(people[actor].id, d));
    expect(status).toBe(expected[action]![actor]);
  });
});

describe("access rules", () => {
  it("a viewer's denied edit leaves the document untouched", async () => {
    const d = await sharedDocument();
    await statusOf(() => saveContent(db, people.viewer.id, d.id, { content: doc("vandalised"), baseRevision: d.revision }));
    const after = await getDocument(db, people.owner.id, d.id);
    expect(after.revision).toBe(d.revision);
    expect(after.excerpt).toBe("v1");
  });

  it("anyone with access can leave a document, which removes only them", async () => {
    const d = await sharedDocument();
    expect(await statusOf(() => removeAccess(db, people.viewer.id, d.id, people.viewer.id))).toBe(200);
    expect(await statusOf(() => getDocument(db, people.viewer.id, d.id))).toBe(404);
    expect(await statusOf(() => getDocument(db, people.editor.id, d.id))).toBe(200);
  });

  it("removing access takes effect on the next request", async () => {
    const d = await sharedDocument();
    await removeAccess(db, people.owner.id, d.id, people.editor.id);
    expect(await statusOf(() => saveContent(db, people.editor.id, d.id, { content: doc("x"), baseRevision: d.revision }))).toBe(404);
  });

  it("a viewer who checks in as editing is shown as viewing", async () => {
    const d = await sharedDocument();
    await heartbeat(db, people.viewer.id, d.id, { mode: "editing" });
    const { people: here } = await heartbeat(db, people.owner.id, d.id, { mode: "viewing" });
    expect(here).toEqual([expect.objectContaining({ id: people.viewer.id, mode: "viewing" })]);
  });

  it("a malformed document id is treated as not found, not as a server error", async () => {
    expect(await statusOf(() => getDocument(db, people.owner.id, "not-a-uuid"))).toBe(404);
  });

  it("only the owner may share, delete and manage access", () => {
    expect((["owner", "editor", "viewer"] as Role[]).filter((r) => can(r, "share"))).toEqual(["owner"]);
    expect((["owner", "editor", "viewer"] as Role[]).filter((r) => can(r, "edit"))).toEqual(["owner", "editor"]);
  });
});
