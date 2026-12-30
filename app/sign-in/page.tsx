import { count, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";
import { type DemoAccount, SignInForm } from "@/components/auth/sign-in-form";
import { getDb } from "@/lib/db/client";
import { documents, documentShares, users } from "@/lib/db/schema";
import { DEMO_PASSWORD, DEMO_USERS } from "@/lib/db/seed";
import { safeNext } from "@/lib/safe-next";
import { currentUser } from "@/lib/server/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; expired?: string }>;
}) {
  const { next, expired } = await searchParams;
  if (await currentUser()) redirect(safeNext(next));
  return (
    <AuthShell wide>
      <SignInForm next={next} expired={expired === "1"} demo={await demoAccounts()} />
    </AuthShell>
  );
}

/**
 * One-click sign-in for reviewers, with live counts so the summary stays true as they share
 * things. Set HIDE_DEMO_ACCOUNTS=1 to turn it off.
 */
async function demoAccounts(): Promise<{ password: string; accounts: DemoAccount[] } | null> {
  if (process.env.HIDE_DEMO_ACCOUNTS === "1") return null;
  const db = await getDb();
  const emails = DEMO_USERS.map((u) => u.email as string);
  const [rows, owned, shared] = await Promise.all([
    db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(inArray(users.email, emails)),
    db
      .select({ email: users.email, n: count() })
      .from(documents)
      .innerJoin(users, eq(users.id, documents.ownerId))
      .where(inArray(users.email, emails))
      .groupBy(users.email),
    db
      .select({ email: users.email, n: count() })
      .from(documentShares)
      .innerJoin(users, eq(users.id, documentShares.userId))
      .where(inArray(users.email, emails))
      .groupBy(users.email),
  ]);
  if (rows.length === 0) return null;
  const countFor = (list: { email: string; n: number }[], email: string) => list.find((r) => r.email === email)?.n ?? 0;
  rows.sort((a, b) => emails.indexOf(a.email) - emails.indexOf(b.email));
  return {
    password: DEMO_PASSWORD,
    accounts: rows.map((row) => ({
      ...row,
      summary: `${row.email} · ${countFor(owned, row.email)} owned, ${countFor(shared, row.email)} shared with them`,
    })),
  };
}
