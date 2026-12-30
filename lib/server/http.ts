import "server-only";

import type { z } from "zod";

import { type Database, getDb } from "@/lib/db/client";

import type { PublicUser } from "./auth";
import { AppError, badRequest, unauthorized } from "./errors";
import { currentUser } from "./session";

/**
 * Every API route goes through `api()` (or `publicApi()` for sign-in and sign-up). It adds, in
 * one place: the same-origin check on writes, the session, and a single error format,
 * `{ error: { code, message, details? } }`, that the browser shows as written.
 */
type Context<P> = { request: Request; params: P; db: Database };
type Next16RouteContext<P> = { params: Promise<P> };

export function api<P = Record<string, never>>(
  handler: (ctx: Context<P> & { user: PublicUser }) => Promise<Response>,
) {
  return wrap<P>(async (ctx) => {
    const user = await currentUser();
    if (!user) throw unauthorized();
    return handler({ ...ctx, user });
  });
}

export function publicApi<P = Record<string, never>>(handler: (ctx: Context<P>) => Promise<Response>) {
  return wrap<P>(handler);
}

function wrap<P>(handler: (ctx: Context<P>) => Promise<Response>) {
  return async (request: Request, context: Next16RouteContext<P>): Promise<Response> => {
    try {
      assertSameOrigin(request);
      const [params, db] = await Promise.all([context.params, getDb()]);
      const response = await handler({ request, params, db });
      response.headers.set("Cache-Control", "no-store");
      return response;
    } catch (error) {
      return errorResponse(error);
    }
  };
}

export function errorResponse(error: unknown): Response {
  if (error instanceof AppError) {
    return Response.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  }
  console.error(error);
  return Response.json(
    { error: { code: "server_error", message: "Something went wrong on our side. Try again in a moment." } },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Writes must come from this site. The session cookie is SameSite=Lax already, which stops
 * most cross-site requests; this also covers older browsers and sibling subdomains.
 */
function assertSameOrigin(request: Request): void {
  if (SAFE_METHODS.has(request.method)) return;
  const origin = request.headers.get("origin");
  if (!origin) return; // Not a browser (curl, tests): no ambient cookie to abuse.
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    originHost = "";
  }
  if (!host || originHost !== host) {
    throw new AppError(403, "cross_origin", "This request didn't come from Margin, so it was refused.");
  }
}

/** Reads and validates a JSON body. Field errors come back as `details`, keyed by field. */
export async function readJson<S extends z.ZodType>(request: Request, schema: S): Promise<z.infer<S>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw badRequest("The request body must be JSON.");
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join(".") || "_";
      fields[key] ??= issue.message;
    }
    throw badRequest(result.error.issues[0]?.message ?? "Check the form and try again.", { fields });
  }
  return result.data;
}

export const json = (data: unknown, status = 200) => Response.json(data, { status });
export const noContent = () => new Response(null, { status: 204 });
