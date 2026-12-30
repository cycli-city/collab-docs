import { z } from "zod";

import { deleteDocument, getDocument, renameDocument } from "@/lib/server/documents";
import { api, json, noContent, readJson } from "@/lib/server/http";

type Params = { id: string };

export const GET = api<Params>(async ({ db, user, params }) => json(await getDocument(db, user.id, params.id)));

/** Renames. Content is saved through PUT /content, which checks the revision. */
export const PATCH = api<Params>(async ({ request, db, user, params }) => {
  const { title } = await readJson(request, z.object({ title: z.string() }));
  return json(await renameDocument(db, user.id, params.id, title));
});

export const DELETE = api<Params>(async ({ db, user, params }) => {
  await deleteDocument(db, user.id, params.id);
  return noContent();
});
