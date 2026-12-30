import { reply, replyInput } from "@/lib/server/comments";
import { api, json, readJson } from "@/lib/server/http";

export const POST = api<{ id: string; threadId: string }>(async ({ request, db, user, params }) =>
  json(await reply(db, user.id, params.id, params.threadId, await readJson(request, replyInput)), 201),
);
