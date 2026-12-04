/**
 * AppError = an error we EXPECT and want to show to the client
 * (bad input, not found, not allowed...). It carries the HTTP status and a
 * short machine-readable `code` that frontends can check, e.g. "validation_error".
 *
 * Any other error (a bug, a crashed library) is UNEXPECTED: the error handler
 * hides its details from the client and logs them for us instead.
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = "Route") => new AppError(404, "not_found", `${what} not found`);
