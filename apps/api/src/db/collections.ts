/**
 * The shape of every document we store, and one function that hands out
 * typed collections.
 *
 * MULTI-TENANCY in one sentence: every piece of business data carries a
 * `businessId`, and every query filters by the businessId of the logged-in
 * user. A "tenant" = one business (one customer of Wakeel AI).
 *
 * We share ONE database and ONE set of collections between all businesses
 * ("shared database, shared schema"). It is the cheapest model and fine for a
 * free cluster; the price is discipline: a query that forgets `businessId`
 * would leak data. That is why routes get the businessId from the session
 * (never from the request body or URL) — see middleware/auth.ts.
 */
import type { Collection, ObjectId } from "mongodb";
import type { BusinessType, City, DocKind, DocumentPage, Language, Role, SpecialPeriod, WeeklyHours } from "@wakeel/shared";
import { getDb } from "./mongo.js";

/**
 * One customer of Wakeel AI (a clinic, a shop...). The "tenant".
 *
 * Day 6 added the profile/settings fields. They are OPTIONAL here because
 * businesses created on Day 4–5 don't have them yet: we fill in defaults when
 * reading (see toBusinessProfile in lib/present.ts) instead of migrating every
 * old document. MongoDB is schemaless, so old and new shapes can live together.
 */
export interface BusinessDoc {
  _id: ObjectId;
  name: string;
  slug: string; // URL-friendly unique name, used later for the public widget/API
  createdAt: Date;
  // ── Day 6: profile & settings ──
  type?: BusinessType;
  city?: City;
  cityOther?: string;
  phone?: string; // +966… (normalised)
  defaultLanguage?: Language; // the language the AI agent starts in
  timezone?: string; // "Asia/Riyadh"
  weeklyHours?: WeeklyHours;
  specialPeriods?: SpecialPeriod[];
  logo?: { url: string; publicId: string; updatedAt: Date };
  updatedAt?: Date;
}

/** A person who logs into the dashboard. Belongs to exactly one business. */
export interface UserDoc {
  _id: ObjectId;
  businessId: ObjectId; // ← the tenant this user belongs to
  name: string;
  email: string; // stored lowercase; unique across Wakeel AI
  passwordHash: string; // bcrypt hash, NEVER the password itself
  role: Role;
  createdAt: Date;
}

/**
 * A login session. The browser holds a random token in a cookie; we store only
 * the SHA-256 HASH of that token as _id. If someone steals a copy of the
 * database, they still can't use the sessions in it.
 */
export interface SessionDoc {
  _id: string; // sha256(token)
  userId: ObjectId;
  businessId: ObjectId;
  createdAt: Date;
  expiresAt: Date; // a TTL index makes MongoDB delete the doc after this time
  userAgent?: string;
}

/**
 * Day 7: one uploaded file of the knowledge base, with its extracted text.
 * The text lives here (per page); the original file lives in Cloudinary.
 */
export interface DocumentDoc {
  _id: ObjectId;
  businessId: ObjectId; // ← tenant
  name: string;
  kind: DocKind;
  mimeType: string;
  size: number;
  sha256: string; // fingerprint of the bytes: the same file can't be uploaded twice
  pages: DocumentPage[];
  pageCount: number;
  charCount: number;
  truncated: boolean;
  status: "ready" | "no_text";
  file?: { publicId: string; resourceType: "raw" }; // missing if storage isn't configured
  uploadedBy: ObjectId;
  uploadedByName: string; // copied at upload time, so the list needs no extra lookup
  createdAt: Date;
}

/** Day 7: a question/answer pair typed in the dashboard. */
export interface FaqDoc {
  _id: ObjectId;
  businessId: ObjectId; // ← tenant
  question: string;
  answer: string;
  createdBy: ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

let indexesReady: Promise<void> | null = null;

/**
 * Indexes = MongoDB's "table of contents". They make lookups fast AND can
 * enforce rules the code alone can't guarantee (two signups at the same
 * millisecond with the same email → the unique index rejects the second one).
 * Created once per process; createIndex is a no-op if the index already exists.
 */
function ensureIndexes(db: Awaited<ReturnType<typeof getDb>>): Promise<void> {
  indexesReady ??= Promise.all([
    db.collection<BusinessDoc>("businesses").createIndex({ slug: 1 }, { unique: true }),
    db.collection<UserDoc>("users").createIndex({ email: 1 }, { unique: true }),
    db.collection<UserDoc>("users").createIndex({ businessId: 1, createdAt: 1 }),
    // TTL index: MongoDB itself deletes expired sessions (checked about once a minute).
    db.collection<SessionDoc>("sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection<SessionDoc>("sessions").createIndex({ userId: 1 }),
    // Day 7: list a business's documents/FAQs newest first, and block duplicate files.
    db.collection<DocumentDoc>("documents").createIndex({ businessId: 1, createdAt: -1 }),
    db.collection<DocumentDoc>("documents").createIndex({ businessId: 1, sha256: 1 }, { unique: true }),
    db.collection<FaqDoc>("faqs").createIndex({ businessId: 1, createdAt: -1 }),
  ])
    .then(() => undefined)
    .catch((err) => {
      indexesReady = null; // retry next time
      throw err;
    });
  return indexesReady;
}

export async function collections(): Promise<{
  businesses: Collection<BusinessDoc>;
  users: Collection<UserDoc>;
  sessions: Collection<SessionDoc>;
  documents: Collection<DocumentDoc>;
  faqs: Collection<FaqDoc>;
}> {
  const db = await getDb();
  await ensureIndexes(db);
  return {
    businesses: db.collection<BusinessDoc>("businesses"),
    users: db.collection<UserDoc>("users"),
    sessions: db.collection<SessionDoc>("sessions"),
    documents: db.collection<DocumentDoc>("documents"),
    faqs: db.collection<FaqDoc>("faqs"),
  };
}
