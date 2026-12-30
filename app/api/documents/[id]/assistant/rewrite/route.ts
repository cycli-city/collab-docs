import { configuredModel, rewrite, rewriteInput } from "@/lib/server/assistant";
import { AppError } from "@/lib/server/errors";
import { api, json, readJson } from "@/lib/server/http";

/** Proposes a rewrite of the selected text. Nothing is changed until the person accepts it. */
export const POST = api<{ id: string }>(async ({ request, db, user, params }) => {
  const model = configuredModel();
  if (!model) throw new AppError(404, "assistant_off", "The writing assistant isn't set up on this site.");
  return json(await rewrite(db, model, user.id, params.id, await readJson(request, rewriteInput)));
});
