/**
 * Business logic for accounts: passwords, sessions and the session cookie.
 * Routes call these functions; they never touch bcrypt or cookies directly.
 *
 * ── Why cookies + server sessions instead of JWT? ──────────────────────────
 * JWT: the server signs a token with the user's data and the browser keeps it
 *      (often in localStorage). The server doesn't store anything, but it also
 *      can't cancel a token before it expires, and JavaScript on the page can
 *      read localStorage (an XSS bug = stolen login).
 * Session cookie (what we do): the browser keeps only a RANDOM ID in an
 *      httpOnly cookie, and the real session lives in MongoDB.
 *        + httpOnly → page JavaScript can't read it, so XSS can't steal it
 *        + logout / "remove this member" takes effect IMMEDIATELY (delete the row)
 *        + role changes apply on the next request (we read the user each time)
 *        − one DB lookup per request (cheap, it's an indexed _id lookup)
 *        − cookies are sent automatically, so we must defend against CSRF
 *          (SameSite=Lax + Origin check in middleware/auth.ts)
 */
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { CookieOptions, Response } from "express";
import type { ObjectId } from "mongodb";
import { isProduction } from "../config/env.js";
import { collections } from "../db/collections.js";

export const SESSION_COOKIE = "wakeel_sid";
const SESSION_DAYS = 7;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;

// ── Passwords ─────────────────────────────────────────────────

/**
 * bcrypt = a deliberately SLOW, salted hash.
 *  - hash: one-way. We can check a password but never recover it.
 *  - salt: a random value mixed in, so two users with the same password get
 *    different hashes (and pre-computed "rainbow tables" are useless).
 *  - cost 10 = 2^10 rounds ≈ 100 ms. Nothing for one login, but an attacker
 *    guessing billions of passwords from a stolen DB is slowed down massively.
 */
const BCRYPT_COST = 10;

export const hashPassword = (password: string) => bcrypt.hash(password, BCRYPT_COST);

// Used when the email doesn't exist, so a wrong email takes as long as a wrong
// password. Otherwise an attacker could time responses to find which emails
// have accounts ("user enumeration").
let dummyHash: Promise<string> | null = null;

export async function verifyPassword(password: string, hash: string | undefined): Promise<boolean> {
  if (!hash) {
    dummyHash ??= hashPassword(randomBytes(16).toString("hex"));
    await bcrypt.compare(password, await dummyHash);
    return false;
  }
  return bcrypt.compare(password, hash);
}

// ── Sessions ──────────────────────────────────────────────────

/** We store only the hash of the token; the token itself lives only in the cookie. */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Create a session row and return the raw token to put in the cookie. */
export async function createSession(userId: ObjectId, businessId: ObjectId, userAgent?: string): Promise<string> {
  // 32 random bytes = 256 bits: impossible to guess.
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const { sessions } = await collections();
  await sessions.insertOne({
    _id: hashToken(token),
    userId,
    businessId,
    createdAt: now,
    expiresAt: new Date(now.getTime() + SESSION_MS),
    userAgent: userAgent?.slice(0, 200),
  });
  return token;
}

export async function deleteSession(token: string): Promise<void> {
  const { sessions } = await collections();
  await sessions.deleteOne({ _id: hashToken(token) });
}

// ── The cookie ────────────────────────────────────────────────

const cookieOptions: CookieOptions = {
  httpOnly: true, // JavaScript in the page can't read it (XSS can't steal it)
  secure: isProduction, // HTTPS only in production (localhost is plain http)
  sameSite: "lax", // not sent on cross-site POST/fetch → main CSRF defence
  path: "/",
};

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_MS });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, cookieOptions);
}
