import { resolveInput, setResolved } from "@/lib/server/comments";
import { api, noContent, readJson } from "@/lib/server/http";

/** Resolves or reopens a thread. */
export const PATCH = api<{ id: string; threadId: string }>(async ({ request, db, user, params }) => {
  const { resolved } = await readJson(request, resolveInput);
  await setResolved(db, user.id, params.id, params.threadId, resolved);
  return noContent();
});
