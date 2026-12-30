import { beforeAll, describe, expect, it } from "vitest";

import type { Database } from "@/lib/db/client";
import { createDocument, getDocument } from "@/lib/server/documents";
import { AppError } from "@/lib/server/errors";
import { changeRole, listAccess, removeAccess, shareDocument, shareInput } from "@/lib/server/sharing";

import { createUser, testDatabase } from "./support/db";

let db: Database;
beforeAll(async () => {
  db = await testDatabase();
});

async function setup() {
  const owner = await createUser(db, "Ava");
  const ben = await createUser(db, "Ben");
  const { id } = await createDocument(db, owner.id, { title: "Brief" });
  return { owner, ben, id };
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

describe("sharing", () => {
  it("grants access by email, whatever the case or spacing", async () => {
    const { owner, ben, id } = await setup();
    const input = shareInput.parse({ email: `  ${ben.email.toUpperCase()} `, role: "editor" });
    const { entry, created } = await shareDocument(db, owner.id, id, input);
    expect(created).toBe(true);
    expect(entry).toEqual({ user: { id: ben.id, name: "Ben", email: ben.email }, role: "editor" });
    expect((await getDocument(db, ben.id, id)).role).toBe("editor");
  });

  it("lists the owner first, then people in the order they were added", async () => {
    const { owner, ben, id } = await setup();
    const cara = await createUser(db, "Cara");
    await shareDocument(db, owner.id, id, { email: ben.email, role: "viewer" });
    await shareDocument(db, owner.id, id, { email: cara.email, role: "editor" });
    expect((await listAccess(db, ben.id, id)).map((e) => [e.user.name, e.role])).toEqual([
      ["Ava", "owner"],
      ["Ben", "viewer"],
      ["Cara", "editor"],
    ]);
  });

  it("changes the role when sharing again with someone who has access", async () => {
    const { owner, ben, id } = await setup();
    await shareDocument(db, owner.id, id, { email: ben.email, role: "viewer" });
    const again = await shareDocument(db, owner.id, id, { email: ben.email, role: "editor" });
    expect(again.created).toBe(false);
    expect((await listAccess(db, owner.id, id)).filter((e) => e.role !== "owner")).toHaveLength(1);
    expect((await getDocument(db, ben.id, id)).role).toBe("editor");
  });

  it("says plainly when nobody has that email", async () => {
    const { owner, id } = await setup();
    expect(await failure(shareDocument(db, owner.id, id, { email: "nobody@example.com", role: "viewer" }))).toEqual({
      status: 404,
      message: "No one with nobody@example.com has an account yet. Ask them to sign up, then share again.",
    });
  });

  it("refuses to share a document with its owner", async () => {
    const { owner, id } = await setup();
    expect(await failure(shareDocument(db, owner.id, id, { email: owner.email, role: "editor" }))).toEqual({
      status: 400,
      message: "You already own this document.",
    });
  });

  it("changes and removes access", async () => {
    const { owner, ben, id } = await setup();
    await shareDocument(db, owner.id, id, { email: ben.email, role: "editor" });
    await changeRole(db, owner.id, id, ben.id, { role: "viewer" });
    expect((await getDocument(db, ben.id, id)).role).toBe("viewer");
    await removeAccess(db, owner.id, id, ben.id);
    expect((await failure(getDocument(db, ben.id, id))).status).toBe(404);
  });

  it("reports a missing share instead of pretending to change it", async () => {
    const { owner, ben, id } = await setup();
    expect((await failure(changeRole(db, owner.id, id, ben.id, { role: "viewer" }))).status).toBe(404);
    expect((await failure(removeAccess(db, owner.id, id, ben.id))).status).toBe(404);
  });

  it.each([
    [{ email: "not-an-email", role: "viewer" }, "Enter a valid email address."],
    [{ email: "a@example.com", role: "owner" }, "Choose Editor or Viewer."],
  ])("validates the request %j", (input, message) => {
    const result = shareInput.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(message);
  });
});
