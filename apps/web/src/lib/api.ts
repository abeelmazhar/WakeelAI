/**
 * The ONE function the dashboard uses to call the API.
 *
 *  - Relative URL ("/api/...") → goes to the dashboard's own domain, and
 *    next.config.ts forwards it to the Express API. The browser attaches the
 *    httpOnly session cookie by itself; our JavaScript never sees or stores it.
 *  - Every API error has the same shape ({ error: { code, message, details } }),
 *    so we turn it into one ApiError class that pages can show or check.
 */
import type { ApiErrorBody, FieldIssue } from "@wakeel/shared";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: FieldIssue[],
  ) {
    super(message);
  }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  // A File/Blob (Day 6: logo upload) is sent as-is, with its own type (image/png…).
  // FormData (Day 7: document upload) is sent as multipart: the browser sets the
  // content-type itself, with the "boundary" that separates the parts.
  // Anything else is sent as JSON.
  const isFile = options.body instanceof Blob;
  const isForm = typeof FormData !== "undefined" && options.body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(path, {
      method: options.method ?? "GET",
      headers:
        options.body === undefined || isForm
          ? undefined
          : { "content-type": isFile ? (options.body as Blob).type || "application/octet-stream" : "application/json" },
      body: options.body === undefined ? undefined : isFile || isForm ? (options.body as BodyInit) : JSON.stringify(options.body),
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
