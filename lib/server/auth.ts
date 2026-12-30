import { createHash, randomBytes } from "node:crypto";

import { and, count, eq, gt, lt, sql } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db/client";
import { sessions, signInFailures, type User, users } from "@/lib/db/schema";

import { AppError } from "./errors";
import { hashPassword, UNUSABLE_HASH, verifyPassword } from "./password";

export const SESSION_COOKIE = "margin_session";
/** Failed sign-ins allowed for one email from one address, per window. */
export const MAX_SIGN_IN_FAILURES = 10;
export const FAILURE_WINDOW_MINUTES = 15;
export const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;

/** What the rest of the app may know about a person. Never includes the password hash. */
export type PublicUser = Pick<User, "id" | "email" | "name">;

export const toPublicUser = ({ id, email, name }: User): PublicUser => ({ id, email, name });

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Enter a valid email address." }));

export const signInInput = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password.").max(200),
});

export const signUpInput = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80, "Use 80 characters or fewer."),
  email: emailSchema,
  password: z
    .string()
    .min(8, "Use at least 8 characters.")
    .max(200, "Use 200 characters or fewer."),
});

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function signIn(
  db: Executor,
  input: z.infer<typeof signInInput>,
  client: { ip: string } = { ip: "unknown" },
): Promise<PublicUser> {
  const key = createHash("sha256").update(`${input.email}\n${client.ip}`).digest("hex");
  const recent = sql`now() - make_interval(mins => ${FAILURE_WINDOW_MINUTES})`;
  const [failures] = await db
    .select({ n: count() })
    .from(signInFailures)
    .where(and(eq(signInFailures.key, key), gt(signInFailures.createdAt, recent)));
  if ((failures?.n ?? 0) >= MAX_SIGN_IN_FAILURES) {
    throw new AppError(
      429,
      "too_many_attempts",
      `Too many failed attempts. Wait ${FAILURE_WINDOW_MINUTES} minutes, then try again.`,
    );
  }

  const [user] = await db.select().from(users).where(eq(users.email, input.email)).limit(1);
  // Hash even for an unknown email, so response time doesn't reveal which emails have accounts.
  const valid = await verifyPassword(input.password, user?.passwordHash ?? UNUSABLE_HASH);
  if (!user || !valid) {
    await db.insert(signInFailures).values({ key });
    throw new AppError(401, "invalid_credentials", "That email and password don't match.");
  }
  await db.delete(signInFailures).where(eq(signInFailures.key, key));
  // Old rows from anyone are no longer needed once their window has passed.
  await db.delete(signInFailures).where(lt(signInFailures.createdAt, recent));
  return toPublicUser(user);
}

export async function signUp(
  db: Executor,
  input: z.infer<typeof signUpInput>,
): Promise<PublicUser> {
  const passwordHash = await hashPassword(input.password);
  const [user] = await db
    .insert(users)
    .values({ name: input.name, email: input.email, passwordHash })
    .onConflictDoNothing({ target: users.email })
    .returning();
  if (!user) {
    throw new AppError(409, "email_taken", "An account with this email already exists. Sign in instead.");
  }
  return toPublicUser(user);
}

/** Creates a session and returns the token for the cookie. Only its hash is stored. */
export async function createSession(db: Executor, userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(sessions).values({ id: hashToken(token), userId, expiresAt });
  // Opportunistic cleanup keeps the table small without a scheduled job.
  await db.delete(sessions).where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, new Date())));
  return { token, expiresAt };
}

export async function userForSession(db: Executor, token: string | undefined): Promise<PublicUser | null> {
  if (!token || token.length > 100) return null;
  const [row] = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return row ? toPublicUser(row.user) : null;
}

export async function endSession(db: Executor, token: string | undefined): Promise<void> {
  if (token) await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
}
