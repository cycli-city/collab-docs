import { api, json } from "@/lib/server/http";
import { getVersion } from "@/lib/server/versions";

export const GET = api<{ id: string; versionId: string }>(async ({ db, user, params }) =>
  json(await getVersion(db, user.id, params.id, params.versionId)),
);
