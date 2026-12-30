"use client";

import { createContext, type ReactNode, useContext } from "react";

import type { PublicUser } from "@/lib/server/auth";

const UserContext = createContext<PublicUser | null>(null);

export function UserProvider({ user, children }: { user: PublicUser; children: ReactNode }) {
  return <UserContext.Provider value={user}>{children}</UserContext.Provider>;
}

/** The signed-in person. Only used below the (app) layout, which guarantees one. */
export function useUser(): PublicUser {
  const user = useContext(UserContext);
  if (!user) throw new Error("useUser must be used inside the signed-in app");
  return user;
}
