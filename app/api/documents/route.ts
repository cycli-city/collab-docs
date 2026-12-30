import { z } from "zod";

import { createDocument, listDocuments, titleSchema } from "@/lib/server/documents";
import { api, json, readJson } from "@/lib/server/http";

export const GET = api(async ({ db, user }) => json(await listDocuments(db, user.id)));

export const POST = api(async ({ request, db, user }) => {
  const { title } = await readJson(request, z.object({ title: titleSchema.optional() }));
  return json(await createDocument(db, user.id, { title }), 201);
});
