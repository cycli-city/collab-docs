/**
 * Errors a person can act on. The API turns these into `{ error: { code, message } }` with the
 * given status; anything else becomes a 500 with a generic message and is logged.
 */
export class AppError extends Error {
  override name = "AppError";
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export const unauthorized = () =>
  new AppError(401, "unauthorized", "Your session has ended. Sign in again to continue.");

/**
 * Deliberately the same for "does not exist" and "not shared with you", so a guessed link
 * reveals nothing about which documents exist.
 */
export const documentNotFound = () =>
  new AppError(404, "not_found", "This document doesn't exist, or it hasn't been shared with you.");

export const forbidden = (message: string) => new AppError(403, "forbidden", message);

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, "invalid_request", message, details);
