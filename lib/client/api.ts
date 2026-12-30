/**
 * The browser's only way to call the API. Errors arrive as `ApiError` with the server's own
 * message, which is written to be shown to people as is. A dropped connection becomes
 * status 0 with a message that says so.
 */
export class ApiError extends Error {
  override name = "ApiError";
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }

  /** Field-level messages from validation errors, keyed by field name. */
  get fields(): Record<string, string> {
    const fields = (this.details as { fields?: Record<string, string> } | undefined)?.fields;
    return fields ?? {};
  }
}

type Options = { method?: string; json?: unknown; body?: BodyInit; keepalive?: boolean; signal?: AbortSignal };

export async function api<T = unknown>(path: string, options: Options = {}): Promise<T> {
  const { method = options.json !== undefined || options.body ? "POST" : "GET", json, body, keepalive, signal } = options;
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: json !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: json !== undefined ? JSON.stringify(json) : body,
      keepalive,
      signal,
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ApiError(0, "network", "Can't reach Margin. Check your connection; we'll keep trying.");
  }
  if (response.status === 204) return undefined as T;
  const data = (await response.json().catch(() => null)) as
    | { error?: { code: string; message: string; details?: unknown } }
    | null;
  if (!response.ok) {
    const error = data?.error;
    throw new ApiError(
      response.status,
      error?.code ?? "unknown",
      error?.message ?? `Something went wrong (${response.status}). Try again.`,
      error?.details,
    );
  }
  return data as T;
}

/** Sends people to sign in again, then back to where they were. */
export function redirectToSignIn() {
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  // A full page load on purpose: it drops every piece of client state from the old session.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/sign-in?next=${next}&expired=1`);
}
