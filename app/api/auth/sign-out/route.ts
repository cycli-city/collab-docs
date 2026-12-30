import { endSession } from "@/lib/server/auth";
import { noContent, publicApi } from "@/lib/server/http";
import { clearSessionCookie, sessionToken } from "@/lib/server/session";

export const POST = publicApi(async ({ db }) => {
  await endSession(db, await sessionToken());
  await clearSessionCookie();
  return noContent();
});
