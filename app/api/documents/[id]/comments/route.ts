import { createThread, listThreads, newThreadInput } from "@/lib/server/comments";
import { api, json, readJson } from "@/lib/server/http";

type Params = { id: string };

export const GET = api<Params>(async ({ db, user, params }) => json(await listThreads(db, user.id, params.id)));

/** Starts a thread with its first comment. The browser places the anchor once this succeeds. */
export const POST = api<Params>(async ({ request, db, user, params }) =>
  json(await createThread(db, user.id, params.id, await readJson(request, newThreadInput)), 201),
);
