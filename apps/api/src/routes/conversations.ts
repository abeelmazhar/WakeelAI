/**
 * /api/conversations: the dashboard's Inbox (Day 12). Every route needs a login.
 *
 *   GET  /api/conversations?filter=all|unread|unanswered&cursor=…&limit=20   list, newest activity first   any role
 *   GET  /api/conversations/:id                                              one conversation + messages   any role
 *   POST /api/conversations/:id/read                                         mark as read                  any role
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
import { conversationListQuerySchema, toFieldIssue, type ConversationResponse, type ConversationsResponse } from "@wakeel/shared";
import { collections, type ConversationDoc } from "../db/collections.js";
import { AppError, notFound } from "../lib/errors.js";
import { idParam } from "../lib/params.js";
import { toConversationDetail, toConversationSummary } from "../lib/present.js";
import { authOf, requireAuth, sameOrigin } from "../middleware/auth.js";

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
    ...(cursor && afterCursor(cursor)),
  };
  // Ask for ONE more than the page: if it exists, there is a next page.
  const [rows, unreadCount] = await Promise.all([
    conversations.find(where, { projection: { messages: 0 } }).sort({ updatedAt: -1, _id: -1 }).limit(limit + 1).toArray(),
    conversations.countDocuments({ businessId, unread: true }),
  ]);
  const page = rows.slice(0, limit);
  res.json({
    conversations: page.map(toConversationSummary),
    nextCursor: rows.length > limit ? makeCursor(page[page.length - 1]) : null,
    unreadCount,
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
