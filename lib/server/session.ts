import "server-only";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { getDb } from "@/lib/db/client";

import { type PublicUser, SESSION_COOKIE, userForSession } from "./auth";

/** The signed-in person for this request, looked up once however many components ask. */
export const currentUser = cache(async (): Promise<PublicUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return userForSession(await getDb(), token);
});

/**
 * For pages: the signed-in person, or a redirect to sign-in that comes back here afterwards.
 * Each page calls this itself, because Next.js renders a page alongside its layout, so a
 * check in the layout alone can't stop the page from running.
 */
export async function requireUser(): Promise<PublicUser> {
  const user = await currentUser();
  if (user) return user;
  const path = (await headers()).get("x-pathname") ?? "/";
  // A signed-out visit to the front door gets the product page; deep links go to sign-in and back.
  redirect(path === "/" ? "/welcome" : `/sign-in?next=${encodeURIComponent(path)}`);
}

export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, // not readable from page scripts
    sameSite: "lax", // not sent on cross-site form posts or fetches
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function sessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}
