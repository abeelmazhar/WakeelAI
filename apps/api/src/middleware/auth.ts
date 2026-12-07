/**
 * Three middlewares that protect the logged-in part of the API.
 *
 *   router.post("/", sameOrigin, requireAuth, requireRole("owner"), validate(schema), handler)
 *                    │            │            │
 *                    │            │            └ 403 if your role isn't allowed
 *                    │            └ 401 if no valid session; sets req.auth
 *                    └ 403 if a browser sent this from another website (CSRF)
 */
import type { RequestHandler } from "express";
import type { ObjectId } from "mongodb";
import type { Role } from "@wakeel/shared";
import { appOrigins } from "../config/env.js";
import { collections } from "../db/collections.js";
import { AppError } from "../lib/errors.js";
import { clearSessionCookie, hashToken, SESSION_COOKIE } from "../services/auth.js";

/** Who is calling. Set by requireAuth; every protected route reads it. */
export interface AuthContext {
  userId: ObjectId;
  businessId: ObjectId; // ← THE tenant. Routes filter every query by this.
  role: Role;
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

const unauthorized = () => new AppError(401, "unauthorized", "Please log in");

/**
 * requireAuth: cookie → session → user.
 *
 * 1. Read the `wakeel_sid` cookie (cookie-parser put it in req.cookies).
 * 2. Hash it and find a session that hasn't expired.
 * 3. Load the user FRESH from the database, so a role change or a removed
 *    member takes effect on their very next request.
 * 4. Put { userId, businessId, role } on req.auth.
 *
 * The businessId comes from the SESSION, never from the body or URL. A user
 * can't "ask" for another business's data: they can only ever get their own.
 */
export const requireAuth: RequestHandler = async (req, res, next) => {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== "string" || token.length < 20) return next(unauthorized());

  const { sessions, users } = await collections();
  const session = await sessions.findOne({ _id: hashToken(token), expiresAt: { $gt: new Date() } });
  // The TTL index deletes old sessions within ~60 s; the expiresAt check covers that gap.
  if (!session) {
    clearSessionCookie(res);
    return next(unauthorized());
  }

  const user = await users.findOne(
    { _id: session.userId, businessId: session.businessId },
    { projection: { role: 1 } },
  );
  if (!user) {
    await sessions.deleteOne({ _id: session._id }); // user was removed → kill the session
    clearSessionCookie(res);
    return next(unauthorized());
  }

  req.auth = { userId: session.userId, businessId: session.businessId, role: user.role, sessionId: session._id };
  next();
};

/**
 * requireRole("owner") → only owners pass. Must come AFTER requireAuth.
 * 403 = "we know who you are, but you're not allowed" (401 = "who are you?").
 */
export const requireRole =
  (...allowed: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.auth) return next(unauthorized());
    if (!allowed.includes(req.auth.role)) {
      return next(new AppError(403, "forbidden", `Only ${allowed.join(" or ")} can do this`));
    }
    next();
  };

/**
 * CSRF protection, part 2 (part 1 is the SameSite=Lax cookie).
 *
 * CSRF = an evil website makes YOUR browser send a request to our API; the
 * browser attaches your cookie automatically, so it would act as you. Browsers
 * always send an `Origin` header with POST/PATCH/DELETE, and a page can't fake
 * it. So: if Origin is present and isn't our dashboard → refuse.
 * No Origin at all = not a browser form/fetch (curl, a server) → no cookie to
 * abuse, so it's allowed through (requireAuth still applies).
 */
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export const sameOrigin: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.get("origin");
  if (origin && !appOrigins.includes(origin)) {
    return next(new AppError(403, "bad_origin", "This request came from a website that isn't allowed"));
  }
  next();
};

/** Small helper so routes never write `req.auth!` everywhere. */
export function authOf(req: Express.Request): AuthContext {
  if (!req.auth) throw unauthorized();
  return req.auth;
}
