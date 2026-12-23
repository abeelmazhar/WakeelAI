/**
 * /api/conversations: the dashboard's Inbox (Day 12). Every route needs a login.
 *
 *   GET  /api/conversations?filter=all|unread|unanswered&cursor=…&limit=20   list, newest activity first   any role
 *   GET  /api/conversations/:id                                              one conversation + messages   any role
 *   POST /api/conversations/:id/read                                         mark as read                  any role
 *   POST /api/conversations/:id/takeover                                     Day 18: a person takes it     owner, manager
 *   POST /api/conversations/:id/reply      { text }                          Day 18: reply (takes it too)  owner, manager
 *   POST /api/conversations/:id/release                                      Day 18: give back to the AI   owner, manager
 *
 * PAGES with a cursor, not "page 3": new chats keep arriving at the top, so
 * "skip 40" would show some conversations twice or skip others. The cursor
 * says "continue after THIS conversation" (its time + id), which stays exact.
 *
 * Tenant rule as always: every query filters by req.auth.businessId; another
 * business's conversation answers 404.
 */
import { Router } from "express";
import { ObjectId, type Filter } from "mongodb";
import { conversationListQuerySchema, staffReplySchema, toFieldIssue, type ConversationResponse, type ConversationsResponse, type StaffReplyInput } from "@wakeel/shared";
import { collections, type ConversationDoc } from "../db/collections.js";
import { AppError, notFound } from "../lib/errors.js";
import { idParam } from "../lib/params.js";
import { toConversationDetail, toConversationSummary } from "../lib/present.js";
import { authOf, requireAuth, requireRole, sameOrigin } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { releaseToAi, staffReply, takeOver, type StaffResult } from "../services/handover.js";

export const conversationsRouter = Router();
conversationsRouter.use(sameOrigin, requireAuth);

/** cursor = "<updatedAt in ms>_<id>" of the last conversation on the previous page. */
const makeCursor = (c: Pick<ConversationDoc, "_id" | "updatedAt">) => `${c.updatedAt.getTime()}_${c._id.toHexString()}`;

function afterCursor(cursor: string): Filter<ConversationDoc> {
  const [ms, id] = cursor.split("_");
  const at = new Date(Number(ms));
  if (Number.isNaN(at.getTime()) || !ObjectId.isValid(id ?? "")) throw new AppError(400, "invalid_cursor", "The cursor is invalid");
  const _id = new ObjectId(id);
  // Older than the cursor, or the same time with a smaller id (same order as the sort).
  return { $or: [{ updatedAt: { $lt: at } }, { updatedAt: at, _id: { $lt: _id } }] };
}

conversationsRouter.get("/", async (req, res) => {
  const parsed = conversationListQuerySchema.safeParse(req.query);
  if (!parsed.success) throw new AppError(400, "validation_error", "The query is invalid", parsed.error.issues.map(toFieldIssue));
  const { filter, cursor, limit } = parsed.data;
  const { businessId } = authOf(req);
  const { conversations } = await collections();

  const where: Filter<ConversationDoc> = {
    businessId,
    ...(filter === "unread" && { unread: true }),
    ...(filter === "unanswered" && { unanswered: { $gt: 0 } }),
    ...(filter === "needs_human" && { status: "needs_human" as const }),
    ...(cursor && afterCursor(cursor)),
  };
  // Ask for ONE more than the page: if it exists, there is a next page.
  const [rows, unreadCount, needsHumanCount] = await Promise.all([
    conversations.find(where, { projection: { messages: 0 } }).sort({ updatedAt: -1, _id: -1 }).limit(limit + 1).toArray(),
    conversations.countDocuments({ businessId, unread: true }),
    conversations.countDocuments({ businessId, status: "needs_human" }),
  ]);
  const page = rows.slice(0, limit);
  res.json({
    conversations: page.map(toConversationSummary),
    nextCursor: rows.length > limit ? makeCursor(page[page.length - 1]) : null,
    unreadCount,
    needsHumanCount,
  } satisfies ConversationsResponse);
});

conversationsRouter.get("/:id", async (req, res) => {
  const { conversations } = await collections();
  const conversation = await conversations.findOne({ _id: idParam(req.params.id, "Conversation"), businessId: authOf(req).businessId });
  if (!conversation) throw notFound("Conversation");
  res.json({ conversation: toConversationDetail(conversation) } satisfies ConversationResponse);
});

/** Separate from GET on purpose: reading data must never change it (GETs can be prefetched or retried). */
conversationsRouter.post("/:id/read", async (req, res) => {
  const { conversations } = await collections();
  const result = await conversations.updateOne({ _id: idParam(req.params.id, "Conversation"), businessId: authOf(req).businessId }, { $set: { unread: false } });
  if (result.matchedCount === 0) throw notFound("Conversation");
  res.status(204).end();
});

// ── Day 18: a person takes over ────────────────────────────────
// Reviewers can read chats but not talk to customers: only owners and managers.

/** The staff member, from the login (their name is shown to the customer). */
async function staffOf(req: Express.Request) {
  const { businessId, userId } = authOf(req);
  const { users } = await collections();
  const user = await users.findOne({ _id: userId, businessId }, { projection: { name: 1 } });
  return { businessId, userId, name: user?.name ?? "Team" };
}

function answer(res: import("express").Response, r: StaffResult) {
  if (r.ok) return res.json({ conversation: toConversationDetail(r.conversation) } satisfies ConversationResponse);
  if (r.reason === "not_found") throw notFound("Conversation");
  // Someone else is already talking to this customer: two people answering at once would confuse them.
  throw new AppError(409, "taken_by_someone_else", `${r.by ?? "Someone else"} is already handling this chat`);
}

conversationsRouter.post("/:id/takeover", requireRole("owner", "manager"), async (req, res) => {
  answer(res, await takeOver(idParam(req.params.id, "Conversation"), await staffOf(req)));
});

conversationsRouter.post("/:id/reply", requireRole("owner", "manager"), validate(staffReplySchema), async (req, res) => {
  const { text } = req.body as StaffReplyInput;
  answer(res, await staffReply(idParam(req.params.id, "Conversation"), await staffOf(req), text));
});

conversationsRouter.post("/:id/release", requireRole("owner", "manager"), async (req, res) => {
  answer(res, await releaseToAi(idParam(req.params.id, "Conversation"), authOf(req).businessId));
});
