import { api, json } from "@/lib/server/http";
import { listVersions } from "@/lib/server/versions";

export const GET = api<{ id: string }>(async ({ db, user, params }) => json(await listVersions(db, user.id, params.id)));
