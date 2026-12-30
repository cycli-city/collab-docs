import { api, json, noContent, readJson } from "@/lib/server/http";
import { heartbeat, heartbeatInput, leave } from "@/lib/server/presence";

type Params = { id: string };

/** A check-in: who else is here, and the document's latest revision. */
export const POST = api<Params>(async ({ request, db, user, params }) =>
  json(await heartbeat(db, user.id, params.id, await readJson(request, heartbeatInput))),
);

export const DELETE = api<Params>(async ({ db, user, params }) => {
  await leave(db, user.id, params.id);
  return noContent();
});
