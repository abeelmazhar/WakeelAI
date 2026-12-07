/**
 * The ONE function the dashboard uses to call the API.
 *
 *  - Relative URL ("/api/...") → goes to the dashboard's own domain, and
 *    next.config.ts forwards it to the Express API. The browser attaches the
 *    httpOnly session cookie by itself; our JavaScript never sees or stores it.
 *  - Every API error has the same shape ({ error: { code, message, details } }),
 *    so we turn it into one ApiError class that pages can show or check.
 */
import type { ApiErrorBody } from "@wakeel/shared";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: { field: string; message: string }[],
  ) {
    super(message);
  }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: options.method ?? "GET",
      headers: options.body === undefined ? undefined : { "content-type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: "same-origin", // send the cookie (same-origin is also the default)
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "network_error", "Can't reach the server. Is the API running?");
  }

  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data as ApiErrorBody | null)?.error;
    throw new ApiError(
      res.status,
      err?.code ?? "unknown_error",
      err?.message ?? `Request failed (${res.status})`,
      err?.details as ApiError["details"],
    );
  }
  return data as T;
}

/** "field → message" map from a validation error, for showing under inputs. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !err.details) return {};
  return Object.fromEntries(err.details.map((d) => [d.field, d.message]));
}
