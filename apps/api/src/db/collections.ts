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
import type { AgentAvatar, AgentReplyLanguage, ApprovalAction, ApprovalStatus, AgentTone, BookingChannel, BookingStatus, BusinessType, City, ConversationChannel, ConversationStatus, HandoverReason, DocKind, DocumentPage, IndexStatus, InvoiceLine, Language, LeadStatus, Role, SpecialPeriod, WeeklyHours } from "@wakeel/shared";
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
  vatNumber?: string; // Day 17: 15 digits; printed on invoices (missing = no invoices)
  defaultLanguage?: Language; // the language the AI agent starts in
  timezone?: string; // "Asia/Riyadh"
  weeklyHours?: WeeklyHours;
  specialPeriods?: SpecialPeriod[];
  logo?: { url: string; publicId: string; updatedAt: Date };
  updatedAt?: Date;
  // ── Day 11: the website chat widget ──
  // key: public id in the embed tag (created the first time the Widget page opens).
  // The other fields are optional: defaults on read, like the Day 6 settings.
  widget?: { key: string; color?: string; greeting?: { en: string; ar: string }; allowedOrigins?: string[] };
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
  index?: IndexDoc; // Day 8 (missing = uploaded before Day 8 → "pending")
}

/** Day 8: the search-index state of a document or FAQ. */
export interface IndexDoc {
  status: IndexStatus;
  chunkCount: number;
  model?: string; // which embedding model made the vectors (they can't be mixed)
  chunking?: string; // documents: chunk size/overlap used, e.g. "500/75" (Day 9)
  error?: string;
  indexedAt?: Date;
}

/**
 * Day 8: one searchable piece of knowledge. A document becomes many chunks;
 * an FAQ is one chunk. `embedding` is the vector the Atlas vector index
 * searches; `businessId` is a FILTER field in that index, so a search can
 * never return another business's chunks.
 */
export interface ChunkDoc {
  _id: ObjectId;
  businessId: ObjectId; // ← tenant
  source: "document" | "faq";
  sourceId: ObjectId; // the document or FAQ this chunk came from
  sourceName: string; // file name or FAQ question (for citations)
  page: number | null; // PDF page (null for FAQs)
  index: number; // position within its source
  text: string;
  embedding: number[];
  model: string;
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
  index?: IndexDoc; // Day 8
}

/** Day 12: one message of a saved conversation. */
export interface MessageDoc {
  role: "user" | "assistant" | "staff"; // Day 18: "staff" = a team member's reply from the Inbox
  text: string;
  at: Date;
  answered?: boolean; // assistant: false = "I don't have that information"
  sources?: { n: number; source: "document" | "faq"; sourceName: string; page: number | null }[]; // assistant: cited sources
  error?: string; // assistant: the reply failed (ai_busy…), the visitor got no answer
  tools?: string[]; // assistant: tools it ran (Day 13), e.g. ["getBusinessHours"]
  authorId?: ObjectId; // staff (Day 18): who wrote it
  author?: string; // staff (Day 18): their name, copied (the customer sees it)
}

/**
 * Day 12: a chat on the business's website, saved for the Inbox.
 * The messages live INSIDE the conversation (embedded array): the Inbox always
 * reads a conversation as a whole, so one document = one read. The array is
 * capped (MAX_CONVERSATION_MESSAGES) so a document never grows without limit
 * (MongoDB's hard limit is 16 MB per document).
 */
export interface ConversationDoc {
  _id: ObjectId;
  businessId: ObjectId; // ← tenant
  publicId: string; // "cv_…": made by the visitor's widget, never sent to the dashboard
  channel: ConversationChannel;
  origin: string | null; // the website it came from
  language: "ar" | "en"; // of the latest question
  messages: MessageDoc[];
  messageCount: number;
  lastMessage: { role: "user" | "assistant" | "staff"; text: string; at: Date };
  unanswered: number; // questions the agent couldn't answer
  unread: boolean; // new messages since the team last opened it
  startedAt: Date;
  updatedAt: Date;
  // Day 18: handover to a human. Missing on older chats = "ai".
  status?: ConversationStatus;
  handover?: { reason: HandoverReason; at: Date; summary: string | null };
  assignee?: { userId: ObjectId; name: string }; // who took it over (status "human")
}

/**
 * Day 14: the business's AI agent, as the owner set it up on the Agents page.
 * Its own collection (not inside the business): the agent is config the
 * prompt is built from, and later a business may have more than one agent
 * (one for the website, one for WhatsApp). Today: one per business (unique
 * index). A business without a document gets the defaults (defaults on read).
 */
export interface AgentDoc {
  _id: ObjectId;
  businessId: ObjectId; // ← tenant
  name: string;
  avatar: AgentAvatar;
  tone: AgentTone;
  language: AgentReplyLanguage;
  instructions: string;
  tools: Record<string, boolean>; // tool name → on/off (unknown/missing names use the default)
  createdAt: Date;
  updatedAt: Date;
  updatedBy: ObjectId;
}

/** Day 15: something customers can book ("Teeth cleaning, 30 min, 150 SAR"). */
export interface ServiceDoc {
  _id: ObjectId;
  businessId: ObjectId; // ← tenant
  name: string;
  description: string;
  durationMinutes: number; // a multiple of 30 (SLOT_MINUTES)
  priceHalalas: number | null; // integer halalas; null = no fixed price
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Day 15: one reserved 30-minute block of the business's calendar. The UNIQUE
 * index on { businessId, start } is what makes double booking impossible:
 * "check, then insert" in code has a gap where two requests both see the time
 * as free; a unique index has no gap, the database accepts exactly one.
 */
export interface SlotDoc {
  _id: ObjectId;
  businessId: ObjectId; // ← tenant
  start: Date; // UTC, on a 30-minute mark
  bookingId: ObjectId;
  createdAt: Date;
}

/** Day 15: an appointment, made by the agent from a chat. */
export interface BookingDoc {
  _id: ObjectId;
  businessId: ObjectId; // ← tenant
  code: string; // "BK-7Q4M2X": what the customer quotes to cancel
  serviceId: ObjectId;
  serviceName: string; // copied: renaming/deleting the service keeps old bookings readable
  durationMinutes: number;
  priceHalalas: number | null;
  start: Date;
  end: Date;
  date: string; // Saudi date "2026-12-20" (the day the booking starts)
  time: string; // Saudi time "16:30"
  customerName: string;
  customerPhone: string; // +9665…
  notes: string;
  status: BookingStatus;
  channel: BookingChannel;
  conversationPublicId?: string; // the website chat it came from (not shown to the dashboard)
  cancelledBy?: "customer" | "staff";
  cancelledAt?: Date;
  cancelledByUser?: ObjectId; // staff cancellations: who (Day 19: or who approved the customer's request)
  createdAt: Date;
}

/**
 * Day 16: one tool call of the agent, saved as it happened. Its own collection
 * (not inside the conversation): the test chat has no conversation, and the log
 * is read as one list across all chats. Entries are only added, never changed.
 */
export interface ActionLogDoc {
  _id: ObjectId;
  businessId: ObjectId; // ← tenant
  runId: ObjectId; // one answer of the agent: its calls share it
  step: number; // the model turn (1, 2, …)
  tool: string;
  input: unknown; // phone numbers masked
  ok: boolean;
  output: unknown; // masked; null when it failed
  error?: string;
  ms: number;
  channel: BookingChannel;
  conversationPublicId?: string; // the website chat it came from (not shown to the dashboard)
  createdAt: Date;
}

/**
 * Day 17: a simplified tax invoice for one booking. The amounts are computed
 * by the server from the booking's saved price (the model never sends a
 * number) and stored, so the invoice stays the same if the price changes
 * later. The seller details are COPIED at issue time for the same reason.
 * Invoices are never edited or deleted (a tax record): a mistake would be
 * fixed with a credit note, a later step.
 */
export interface InvoiceDoc {
  _id: ObjectId;
  businessId: ObjectId; // ← tenant
  seq: number; // 1, 2, 3… per business (unique index): "INV-000001"
  number: string;
  /** Random, for the customer's download link (/api/i/<token>): unguessable, like a share link. */
  publicToken: string;
  bookingId: ObjectId; // unique: one invoice per booking
  bookingCode: string;
  appointment: { date: string; time: string };
  seller: { name: string; vatNumber: string; city: string; phone?: string };
  customerName: string;
  customerPhone: string; // +9665… (shown masked on the PDF)
  lines: InvoiceLine[];
  netHalalas: number;
  vatHalalas: number;
  totalHalalas: number;
  vatRatePercent: number;
  channel: BookingChannel;
  conversationPublicId?: string;
  issuedAt: Date;
}

/** Day 17: a customer who wants the team to contact them (saved by the agent). */
export interface LeadDoc {
  _id: ObjectId;
  businessId: ObjectId; // ← tenant
  customerName: string;
  customerPhone: string; // +9665…
  need: string;
  status: LeadStatus;
  channel: BookingChannel;
  conversationPublicId?: string;
  createdAt: Date;
  updatedAt: Date;
  statusChangedBy?: ObjectId;
}

/**
 * Day 19: a risky action the agent asked for, waiting for a person (the Approvals page).
 * The full mobile number is NOT copied here: the booking already has it.
 */
export interface ApprovalDoc {
  _id: ObjectId;
  businessId: ObjectId; // ← tenant
  action: ApprovalAction;
  status: ApprovalStatus;
  bookingId: ObjectId;
  booking: { code: string; service: string; date: string; time: string }; // a copy, to show the request
  customerName: string;
  phoneMasked: string; // "+9665•••••567"
  channel: BookingChannel;
  conversationPublicId?: string; // to tell the customer the decision in their chat
  requestedAt: Date;
  decidedAt?: Date;
  decidedBy?: { userId: ObjectId; name: string };
  failReason?: string;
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
    // Day 11: find a business by its widget key; sparse = businesses without a key are left out.
    db.collection<BusinessDoc>("businesses").createIndex({ "widget.key": 1 }, { unique: true, sparse: true }),
    db.collection<UserDoc>("users").createIndex({ email: 1 }, { unique: true }),
    db.collection<UserDoc>("users").createIndex({ businessId: 1, createdAt: 1 }),
    // TTL index: MongoDB itself deletes expired sessions (checked about once a minute).
    db.collection<SessionDoc>("sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection<SessionDoc>("sessions").createIndex({ userId: 1 }),
    // Day 7: list a business's documents/FAQs newest first, and block duplicate files.
    db.collection<DocumentDoc>("documents").createIndex({ businessId: 1, createdAt: -1 }),
    db.collection<DocumentDoc>("documents").createIndex({ businessId: 1, sha256: 1 }, { unique: true }),
    db.collection<FaqDoc>("faqs").createIndex({ businessId: 1, createdAt: -1 }),
    // Day 8: replace/delete all chunks of one source. (The VECTOR index is a
    // different kind of index, made by scripts/create-vector-index.mts.)
    db.collection<ChunkDoc>("chunks").createIndex({ businessId: 1, sourceId: 1, index: 1 }),
    // Day 12: the widget finds "its" conversation by (business, cv_ id); unique, so two
    // first messages arriving at once can't create two conversations.
    db.collection<ConversationDoc>("conversations").createIndex({ businessId: 1, publicId: 1 }, { unique: true }),
    // The Inbox: newest activity first (+ _id so the page cursor is exact).
    db.collection<ConversationDoc>("conversations").createIndex({ businessId: 1, updatedAt: -1, _id: -1 }),
    // Day 18: the Inbox's "Needs human" filter and its count.
    db.collection<ConversationDoc>("conversations").createIndex({ businessId: 1, status: 1, updatedAt: -1 }),
    // Day 14: one agent per business (for now); unique, so two first saves can't make two.
    db.collection<AgentDoc>("agents").createIndex({ businessId: 1 }, { unique: true }),
    db.collection<ServiceDoc>("services").createIndex({ businessId: 1, createdAt: 1 }),
    db.collection<SlotDoc>("slots").createIndex({ businessId: 1, start: 1 }, { unique: true }), // ← no double booking
    db.collection<SlotDoc>("slots").createIndex({ bookingId: 1 }),
    db.collection<BookingDoc>("bookings").createIndex({ businessId: 1, code: 1 }, { unique: true }),
    db.collection<BookingDoc>("bookings").createIndex({ businessId: 1, start: 1 }),
    db.collection<BookingDoc>("bookings").createIndex({ businessId: 1, customerPhone: 1, status: 1, start: 1 }),
    // Day 16: the Action Log, newest first (+ _id so the page cursor is exact).
    db.collection<ActionLogDoc>("actionLogs").createIndex({ businessId: 1, createdAt: -1, _id: -1 }),
    // Day 17: invoice numbers can't repeat (two invoices at the same moment: the database accepts one, the other retries).
    db.collection<InvoiceDoc>("invoices").createIndex({ businessId: 1, seq: 1 }, { unique: true }),
    db.collection<InvoiceDoc>("invoices").createIndex({ businessId: 1, bookingId: 1 }, { unique: true }), // one per booking
    db.collection<InvoiceDoc>("invoices").createIndex({ publicToken: 1 }, { unique: true }),
    db.collection<LeadDoc>("leads").createIndex({ businessId: 1, createdAt: -1 }),
    db.collection<LeadDoc>("leads").createIndex({ businessId: 1, customerPhone: 1, status: 1 }),
    // Day 19: the Approvals page (waiting first, newest first) and ONE waiting request per booking.
    db.collection<ApprovalDoc>("approvals").createIndex({ businessId: 1, status: 1, requestedAt: -1 }),
    db.collection<ApprovalDoc>("approvals").createIndex(
      { businessId: 1, bookingId: 1, action: 1 },
      { unique: true, partialFilterExpression: { status: "pending" }, name: "one_pending_per_booking" },
    ),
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
  chunks: Collection<ChunkDoc>;
  conversations: Collection<ConversationDoc>;
  agents: Collection<AgentDoc>;
  services: Collection<ServiceDoc>;
  slots: Collection<SlotDoc>;
  bookings: Collection<BookingDoc>;
  actionLogs: Collection<ActionLogDoc>;
  invoices: Collection<InvoiceDoc>;
  leads: Collection<LeadDoc>;
  approvals: Collection<ApprovalDoc>;
}> {
  const db = await getDb();
  await ensureIndexes(db);
  return {
    businesses: db.collection<BusinessDoc>("businesses"),
    users: db.collection<UserDoc>("users"),
    sessions: db.collection<SessionDoc>("sessions"),
    documents: db.collection<DocumentDoc>("documents"),
    faqs: db.collection<FaqDoc>("faqs"),
    chunks: db.collection<ChunkDoc>("chunks"),
    conversations: db.collection<ConversationDoc>("conversations"),
    agents: db.collection<AgentDoc>("agents"),
    services: db.collection<ServiceDoc>("services"),
    slots: db.collection<SlotDoc>("slots"),
    bookings: db.collection<BookingDoc>("bookings"),
    actionLogs: db.collection<ActionLogDoc>("actionLogs"),
    invoices: db.collection<InvoiceDoc>("invoices"),
    leads: db.collection<LeadDoc>("leads"),
    approvals: db.collection<ApprovalDoc>("approvals"),
  };
}
