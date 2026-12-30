import { api, json } from "@/lib/server/http";
import { restoreVersion } from "@/lib/server/versions";

export const POST = api<{ id: string; versionId: string }>(async ({ db, user, params }) =>
  json(await restoreVersion(db, user.id, params.id, params.versionId)),
);
