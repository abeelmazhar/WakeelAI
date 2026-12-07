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
import type { ZodType, core } from "zod";
import type { FieldIssue, ValidationRule } from "@wakeel/shared";
import { AppError } from "../lib/errors.js";

/**
 * Day 5: turn zod's issue into a small, stable "rule" the dashboard can
 * translate (Arabic/English). The English `message` stays for API users.
 */
function toFieldIssue(issue: core.$ZodIssue): FieldIssue {
  const field = issue.path.join(".") || "(body)";
  let rule: ValidationRule = "invalid";
  let params: FieldIssue["params"];
  if (issue.code === "invalid_type" && issue.input === undefined) rule = "required";
  else if (issue.code === "too_small") {
    const minimum = Number(issue.minimum);
    // .min(1) on a string = "can't be empty" → show "required", not "at least 1 character".
    rule = minimum <= 1 ? "required" : "too_small";
    params = { minimum };
  } else if (issue.code === "too_big") {
    rule = "too_big";
    params = { maximum: Number(issue.maximum) };
  } else if (issue.code === "invalid_format" && issue.format === "email") rule = "invalid_email";
  return { field, message: issue.message, rule, ...(params && { params }) };
}

export const validate =
  (schema: ZodType): RequestHandler =>
  (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.issues.map(toFieldIssue);
      // Passing an error to next() skips the route and jumps to the error handler.
      return next(new AppError(400, "validation_error", "The request body is invalid", details));
    }
    req.body = result.data;
    next();
  };
