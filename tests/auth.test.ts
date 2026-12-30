import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";

import type { Database } from "@/lib/db/client";
import { sessions, users } from "@/lib/db/schema";
import {
  createSession,
  endSession,
  signIn,
  signInInput,
  signUp,
  signUpInput,
  userForSession,
} from "@/lib/server/auth";
import { AppError } from "@/lib/server/errors";
import { hashPassword, verifyPassword } from "@/lib/server/password";

import { testDatabase } from "./support/db";

let db: Database;
beforeAll(async () => {
  db = await testDatabase();
});

async function status(promise: Promise<unknown>) {
  try {
    await promise;
    return 200;
  } catch (error) {
    if (error instanceof AppError) return error.status;
    throw error;
  }
}

describe("passwords", () => {
  it("verifies the right password and rejects others", async () => {
    const hash = await hashPassword("correct horse");
    expect(hash).not.toContain("correct horse");
    expect(await verifyPassword("correct horse", hash)).toBe(true);
    expect(await verifyPassword("correct hors", hash)).toBe(false);
    expect(await verifyPassword("anything", "not-a-hash")).toBe(false);
  });

  it("salts every hash", async () => {
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });
});

describe("accounts and sessions", () => {
  it("signs up, signs in with any email casing, and never exposes the hash", async () => {
    const input = signUpInput.parse({ name: "Dana", email: "Dana@Example.com", password: "long enough" });
    const user = await signUp(db, input);
    expect(user).toEqual({ id: expect.any(String), name: "Dana", email: "dana@example.com" });
    expect(user).not.toHaveProperty("passwordHash");

    const again = await signIn(db, signInInput.parse({ email: " DANA@example.com", password: "long enough" }));
    expect(again.id).toBe(user.id);
  });

  it("refuses a second account with the same email", async () => {
    const input = signUpInput.parse({ name: "Eli", email: "eli@example.com", password: "long enough" });
    await signUp(db, input);
    expect(await status(signUp(db, { ...input, name: "Other Eli" }))).toBe(409);
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    await signUp(db, signUpInput.parse({ name: "Fay", email: "fay@example.com", password: "long enough" }));
    const wrong = signIn(db, { email: "fay@example.com", password: "wrong" }).catch((e: AppError) => e.message);
    const unknown = signIn(db, { email: "nobody@example.com", password: "wrong" }).catch((e: AppError) => e.message);
    expect(await wrong).toBe("That email and password don't match.");
    expect(await unknown).toBe("That email and password don't match.");
  });

  it("slows password guessing: after 10 failures, even the right password waits", async () => {
    await signUp(db, signUpInput.parse({ name: "Ivy", email: "ivy@example.com", password: "long enough" }));
    const attacker = { ip: "203.0.113.9" };
    for (let i = 0; i < 10; i++) {
      expect(await status(signIn(db, { email: "ivy@example.com", password: `guess ${i}` }, attacker))).toBe(401);
    }
    expect(await status(signIn(db, { email: "ivy@example.com", password: "long enough" }, attacker))).toBe(429);
    // Ivy, from her own address, is not locked out by someone else's guessing.
    expect(await status(signIn(db, { email: "ivy@example.com", password: "long enough" }, { ip: "198.51.100.4" }))).toBe(200);
  });

  it("clears the count after a successful sign-in", async () => {
    await signUp(db, signUpInput.parse({ name: "Jo", email: "jo@example.com", password: "long enough" }));
    const me = { ip: "198.51.100.7" };
    for (let i = 0; i < 9; i++) await status(signIn(db, { email: "jo@example.com", password: "typo" }, me));
    expect(await status(signIn(db, { email: "jo@example.com", password: "long enough" }, me))).toBe(200);
    expect(await status(signIn(db, { email: "jo@example.com", password: "typo" }, me))).toBe(401);
    expect(await status(signIn(db, { email: "jo@example.com", password: "long enough" }, me))).toBe(200);
  });

  it("requires passwords of at least 8 characters", () => {
    const result = signUpInput.safeParse({ name: "G", email: "g@example.com", password: "short" });
    expect(result.error?.issues[0]?.message).toBe("Use at least 8 characters.");
  });

  it("stores only a hash of the session token, and ends sessions on sign-out", async () => {
    const user = await signUp(db, signUpInput.parse({ name: "Hal", email: "hal@example.com", password: "long enough" }));
    const { token } = await createSession(db, user.id);
    const stored = await db.select().from(sessions).where(eq(sessions.userId, user.id));
    expect(stored).toHaveLength(1);
    expect(stored[0]!.id).not.toBe(token);

    expect((await userForSession(db, token))?.id).toBe(user.id);
    await endSession(db, token);
    expect(await userForSession(db, token)).toBeNull();
  });

  it("ignores expired, unknown and missing tokens", async () => {
    const [user] = await db.select().from(users).where(eq(users.email, "hal@example.com"));
    const { token } = await createSession(db, user!.id);
    await db.update(sessions).set({ expiresAt: sql`now() - interval '1 second'` }).where(eq(sessions.userId, user!.id));
    expect(await userForSession(db, token)).toBeNull();
    expect(await userForSession(db, "made-up")).toBeNull();
    expect(await userForSession(db, undefined)).toBeNull();
  });
});
