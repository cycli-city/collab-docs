import type { ReactNode } from "react";

import { UserProvider } from "@/components/user-context";
import { requireUser } from "@/lib/server/session";

/** Everything inside needs a signed-in person. Pages check too; see requireUser. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return <UserProvider user={user}>{children}</UserProvider>;
}
