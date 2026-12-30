import { createSession, signIn, signInInput } from "@/lib/server/auth";
import { json, publicApi, readJson } from "@/lib/server/http";
import { setSessionCookie } from "@/lib/server/session";

export const POST = publicApi(async ({ request, db }) => {
  const user = await signIn(db, await readJson(request, signInInput));
  const { token, expiresAt } = await createSession(db, user.id);
  await setSessionCookie(token, expiresAt);
  return json({ user });
});
