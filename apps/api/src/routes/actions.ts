/**
 * /api/actions: the Action Log (Day 16). Needs a login; any role may read it.
 *
 *   GET /api/actions?cursor=…&limit=50     every tool call of the agent, newest first
 *
 * Read-only on purpose: a log that can be edited proves nothing. The page for
 * it comes on Day 20. Cursor pages, like the Inbox (see routes/conversations.ts).
 */
import { Router } from "express";
import { ObjectId, type Filter } from "mongodb";
import { actionLogQuerySchema, toFieldIssue, type ActionLogResponse } from "@wakeel/shared";
import { collections, type ActionLogDoc } from "../db/collections.js";
import { AppError } from "../lib/errors.js";
import { toActionLogEntry } from "../lib/present.js";
import { authOf, requireAuth, sameOrigin } from "../middleware/auth.js";

export const actionsRouter = Router();
actionsRouter.use(sameOrigin, requireAuth);

/** cursor = "<createdAt in ms>_<id>" of the last entry on the previous page. */
const makeCursor = (a: ActionLogDoc) => `${a.createdAt.getTime()}_${a._id.toHexString()}`;

function afterCursor(cursor: string): Filter<ActionLogDoc> {
  const [ms, id] = cursor.split("_");
  const at = new Date(Number(ms));
  if (Number.isNaN(at.getTime()) || !ObjectId.isValid(id ?? "")) throw new AppError(400, "invalid_cursor", "The cursor is invalid");
  return { $or: [{ createdAt: { $lt: at } }, { createdAt: at, _id: { $lt: new ObjectId(id) } }] };
}

actionsRouter.get("/", async (req, res) => {
  const parsed = actionLogQuerySchema.safeParse(req.query);
  if (!parsed.success) throw new AppError(400, "validation_error", "The query is invalid", parsed.error.issues.map(toFieldIssue));
  const { cursor, limit } = parsed.data;
  const { actionLogs } = await collections();
  const rows = await actionLogs
    .find({ businessId: authOf(req).businessId, ...(cursor && afterCursor(cursor)) })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1) // one more than the page: if it exists, there is a next page
    .toArray();
  const page = rows.slice(0, limit);
  res.json({
    actions: page.map(toActionLogEntry),
    nextCursor: rows.length > limit ? makeCursor(page[page.length - 1]) : null,
  } satisfies ActionLogResponse);
});
