import { configuredModel, summarize } from "@/lib/server/assistant";
import { AppError } from "@/lib/server/errors";
import { api, json } from "@/lib/server/http";

/** A short summary of the saved document, shown to the person and not stored. */
export const POST = api<{ id: string }>(async ({ db, user, params }) => {
  const model = configuredModel();
  if (!model) throw new AppError(404, "assistant_off", "The writing assistant isn't set up on this site.");
  return json(await summarize(db, model, user.id, params.id));
});
