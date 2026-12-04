/**
 * Middleware #1 — runs FIRST on every request.
 *
 * What a middleware is: a function (req, res, next) that Express runs, in the
 * order you `app.use()` them, before your route. It can read/change the
 * request, end the response early, or call next() to pass it on. Think of a
 * line of checkpoints at an airport: each one does one job.
 *
 * This one does two jobs:
 *  1. Gives each request a unique ID (req.id) and returns it in the
 *     X-Request-Id header. When a customer reports a problem, that ID lets
 *     us find the exact request in the logs.
 *  2. Logs one line when the response finishes: method, path, status, time.
 */
import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

// Tell TypeScript that every Express request now has an `id` field.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      id: string;
    }
  }
}

export const requestContext: RequestHandler = (req, res, next) => {
  // Reuse the caller's ID if it sent a sane one (useful when services call each other).
  const incoming = req.header("x-request-id");
  req.id = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
  res.setHeader("X-Request-Id", req.id);

  const started = process.hrtime.bigint();
  // "finish" fires after the last byte is sent, so we know the final status.
  res.on("finish", () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} ${ms.toFixed(0)}ms [${req.id.slice(0, 8)}]`);
  });

  next(); // pass the request to the next middleware/route
};
