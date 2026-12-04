/**
 * The LAST middlewares in the chain.
 *
 * notFoundHandler: no route matched → 404 in our standard error shape.
 *
 * errorHandler: Express recognises it as an error handler because it has FOUR
 * arguments (err, req, res, next). Any `throw` in a route, or any next(err),
 * ends up here. In Express 5, errors from `async` routes also arrive here
 * automatically (in Express 4 you needed try/catch in every route).
 *
 * One central place means:
 *  - every error response has the same JSON shape (ApiErrorBody)
 *  - internal details (stack traces, provider messages, keys in URLs) are never
 *    leaked to clients; we log them with the request ID instead.
 */
import type { ErrorRequestHandler, RequestHandler } from "express";
import { AIConfigError, AIProviderError } from "@wakeel/ai";
import type { ApiErrorBody } from "@wakeel/shared";
import { AppError, notFound } from "../lib/errors.js";

export const notFoundHandler: RequestHandler = (_req, _res, next) => next(notFound());

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let status = 500;
  let code = "internal_error";
  let message = "Something went wrong. Please try again.";
  let details: unknown;

  if (err instanceof AppError) {
    ({ status, code, message, details } = err);
  } else if (err instanceof AIProviderError) {
    // The AI company failed, not us → 502 Bad Gateway, or 503 when they're
    // busy/rate-limiting (429/503) so the client knows retrying later can work.
    const busy = err.upstreamStatus === 429 || err.upstreamStatus === 503;
    status = busy ? 503 : 502;
    code = busy ? "ai_busy" : "ai_provider_error";
    message = busy ? "The AI service is busy. Please try again in a moment." : "The AI service failed to answer.";
    console.error(`[${req.id}] AI provider ${err.provider} failed (${err.upstreamStatus ?? "?"}): ${err.message}`);
  } else if (err instanceof AIConfigError) {
    code = "ai_not_configured";
    console.error(`[${req.id}] ${err.message}`);
  } else if (err?.type === "entity.parse.failed") {
    // express.json() couldn't parse the body: the client sent broken JSON.
    status = 400;
    code = "invalid_json";
    message = "The request body is not valid JSON";
  } else if (err?.type === "entity.too.large") {
    status = 413;
    code = "payload_too_large";
    message = "The request body is too large";
  } else {
    console.error(`[${req.id}] Unexpected error:`, err); // a bug: log everything, show nothing
  }

  const body: ApiErrorBody = { error: { code, message, requestId: req.id, ...(details ? { details } : {}) } };
  res.status(status).json(body);
};
