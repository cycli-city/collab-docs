import { saveContent, saveInput } from "@/lib/server/documents";
import { api, json, readJson } from "@/lib/server/http";

/**
 * Saves the whole document. 409 means someone else saved first; the response carries their
 * content and revision so the editor can let the person choose.
 */
export const PUT = api<{ id: string }>(async ({ request, db, user, params }) =>
  json(await saveContent(db, user.id, params.id, await readJson(request, saveInput))),
);
