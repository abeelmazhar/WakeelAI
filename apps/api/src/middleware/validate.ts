/**
 * Middleware factory: validate(schema) returns a middleware that checks
 * req.body against a zod schema BEFORE the route runs.
 *
 * WHY: never trust data from the network. Anyone can send anything to an API
 * with Postman or curl, not just our own frontend. If the body is wrong we
 * stop here with a 400 and a list of what's wrong, so the route code can
 * assume the data is valid and stay simple.
 *
 * Bonus: zod also CLEANS the data (e.g. trims strings, drops unknown fields),
 * and we replace req.body with that cleaned version.
 */
import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { AppError } from "../lib/errors.js";

export const validate =
  (schema: ZodType): RequestHandler =>
  (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ field: i.path.join(".") || "(body)", message: i.message }));
      // Passing an error to next() skips the route and jumps to the error handler.
      return next(new AppError(400, "validation_error", "The request body is invalid", details));
    }
    req.body = result.data;
    next();
  };
