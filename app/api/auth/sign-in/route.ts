import { createSession, signIn, signInInput } from "@/lib/server/auth";
import { json, publicApi, readJson } from "@/lib/server/http";
import { setSessionCookie } from "@/lib/server/session";

export const POST = publicApi(async ({ request, db }) => {
  // Vercel sets x-forwarded-for to the visitor's address; the first entry is theirs.
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const user = await signIn(db, await readJson(request, signInInput), { ip });
  const { token, expiresAt } = await createSession(db, user.id);
  await setSessionCookie(token, expiresAt);
  return json({ user });
});
