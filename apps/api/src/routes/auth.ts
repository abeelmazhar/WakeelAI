/**
 * /api/auth — sign up, log in, log out, "who am I?".
 *
 *   POST /api/auth/register  new business + its owner → sets the cookie
 *   POST /api/auth/login     email + password        → sets the cookie
 *   POST /api/auth/logout    deletes the session      → clears the cookie
 *   GET  /api/auth/me        who is logged in (the dashboard calls this on load)
 */
import { randomBytes } from "node:crypto";
import { Router } from "express";
import { MongoServerError, ObjectId } from "mongodb";
import { loginSchema, registerSchema, type LoginInput, type MeResponse, type RegisterInput } from "@wakeel/shared";
import { collections, type BusinessDoc, type UserDoc } from "../db/collections.js";
import { AppError } from "../lib/errors.js";
import { toPublicBusiness, toPublicUser } from "../lib/present.js";
import { authOf, requireAuth, sameOrigin } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import {
  clearSessionCookie,
  createSession,
  deleteSession,
  hashPassword,
  SESSION_COOKIE,
  setSessionCookie,
  verifyPassword,
} from "../services/auth.js";

export const authRouter = Router();

// Every route here changes state except /me, so check the Origin on all of them.
authRouter.use(sameOrigin);

const emailTaken = () => new AppError(409, "email_taken", "An account with this email already exists");

/** "Al Noor Dental!" → "al-noor-dental-x7k2" (suffix keeps it unique). */
function makeSlug(name: string): string {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${base || "business"}-${randomBytes(3).toString("hex")}`;
}

authRouter.post("/register", validate(registerSchema), async (req, res) => {
  const input = req.body as RegisterInput;
  const { businesses, users } = await collections();

  // Friendly early check. The UNIQUE INDEX below is the real guarantee.
  if (await users.findOne({ email: input.email }, { projection: { _id: 1 } })) throw emailTaken();

  const now = new Date();
  const business: BusinessDoc = { _id: new ObjectId(), name: input.businessName, slug: makeSlug(input.businessName), createdAt: now };
  const user: UserDoc = {
    _id: new ObjectId(),
    businessId: business._id,
    name: input.name,
    email: input.email,
    passwordHash: await hashPassword(input.password),
    role: "owner", // whoever creates the business owns it
    createdAt: now,
  };

  await businesses.insertOne(business);
  try {
    await users.insertOne(user);
  } catch (err) {
    // Two signups with the same email at the same moment: the unique index
    // rejects the second one (error 11000). Undo the business we just made.
    await businesses.deleteOne({ _id: business._id });
    if (err instanceof MongoServerError && err.code === 11000) throw emailTaken();
    throw err;
  }

  setSessionCookie(res, await createSession(user._id, business._id, req.get("user-agent")));
  const body: MeResponse = { user: toPublicUser(user), business: toPublicBusiness(business) };
  res.status(201).json(body);
});

authRouter.post("/login", validate(loginSchema), async (req, res) => {
  const { email, password } = req.body as LoginInput;
  const { businesses, users } = await collections();

  const user = await users.findOne({ email });
  // Same message for "no such email" and "wrong password": don't tell an
  // attacker which emails have accounts. verifyPassword also takes the same time.
  const ok = await verifyPassword(password, user?.passwordHash);
  if (!user || !ok) throw new AppError(401, "invalid_credentials", "Email or password is incorrect");

  const business = await businesses.findOne({ _id: user.businessId });
  if (!business) throw new AppError(401, "invalid_credentials", "Email or password is incorrect");

  // A NEW random session on every login (never reuse an old one: prevents "session fixation").
  setSessionCookie(res, await createSession(user._id, user.businessId, req.get("user-agent")));
  const body: MeResponse = { user: toPublicUser(user), business: toPublicBusiness(business) };
  res.json(body);
});

authRouter.post("/logout", async (req, res) => {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  // Delete the session in the DATABASE, not just the cookie: even if someone
  // copied the cookie, it's now useless. (With JWT you can't do this.)
  if (typeof token === "string") await deleteSession(token);
  clearSessionCookie(res);
  res.status(204).end();
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const { userId, businessId } = authOf(req);
  const { businesses, users } = await collections();
  const [user, business] = await Promise.all([
    users.findOne({ _id: userId, businessId }),
    businesses.findOne({ _id: businessId }),
  ]);
  if (!user || !business) throw new AppError(401, "unauthorized", "Please log in");
  const body: MeResponse = { user: toPublicUser(user), business: toPublicBusiness(business) };
  res.json(body);
});
