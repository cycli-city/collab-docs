import { api, json, readJson } from "@/lib/server/http";
import { listAccess, shareDocument, shareInput } from "@/lib/server/sharing";

type Params = { id: string };

export const GET = api<Params>(async ({ db, user, params }) => json(await listAccess(db, user.id, params.id)));

export const POST = api<Params>(async ({ request, db, user, params }) => {
  const { entry, created } = await shareDocument(db, user.id, params.id, await readJson(request, shareInput));
  return json(entry, created ? 201 : 200);
});
