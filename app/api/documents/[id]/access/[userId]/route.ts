import { api, json, noContent, readJson } from "@/lib/server/http";
import { changeRole, removeAccess, roleInput } from "@/lib/server/sharing";

type Params = { id: string; userId: string };

export const PATCH = api<Params>(async ({ request, db, user, params }) =>
  json(await changeRole(db, user.id, params.id, params.userId, await readJson(request, roleInput))),
);

/** The owner removing someone, or a person leaving a document shared with them. */
export const DELETE = api<Params>(async ({ db, user, params }) => {
  await removeAccess(db, user.id, params.id, params.userId);
  return noContent();
});
