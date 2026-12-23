/**
 * Day 19: the Approvals page.
 *
 *   GET  /api/approvals?filter=pending|done   waiting (oldest first) or decided (newest first)   any role
 *   POST /api/approvals/:id                   { decision: "approve" | "reject" }                 owner, manager, reviewer
 *
 * Reviewers can decide too: approving the AI's risky actions is the job the
 * reviewer role was made for. Everyone sees only their own business's requests.
 */
import { Router } from "express";
import { APPROVAL_FILTERS, approvalDecisionSchema, type ApprovalDecision, type ApprovalFilter, type ApprovalResponse, type ApprovalsResponse } from "@wakeel/shared";
import { collections } from "../db/collections.js";
import { AppError, notFound } from "../lib/errors.js";
import { idParam } from "../lib/params.js";
import { toApproval } from "../lib/present.js";
import { authOf, requireAuth, requireRole, sameOrigin } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { decide } from "../services/approvals.js";

export const approvalsRouter = Router();
approvalsRouter.use(sameOrigin, requireAuth);

const LIST_LIMIT = 200;

approvalsRouter.get("/", async (req, res) => {
  const { businessId } = authOf(req);
  const filter: ApprovalFilter = APPROVAL_FILTERS.includes(req.query.filter as ApprovalFilter) ? (req.query.filter as ApprovalFilter) : "pending";
  const { approvals } = await collections();
  const [list, pendingCount] = await Promise.all([
    filter === "pending"
      ? approvals.find({ businessId, status: "pending" }).sort({ requestedAt: 1 }).limit(LIST_LIMIT).toArray() // the longest waiting first
      : approvals.find({ businessId, status: { $ne: "pending" } }).sort({ requestedAt: -1 }).limit(LIST_LIMIT).toArray(),
    approvals.countDocuments({ businessId, status: "pending" }),
  ]);
  res.json({ approvals: list.map(toApproval), pendingCount } satisfies ApprovalsResponse);
});

approvalsRouter.post("/:id", requireRole("owner", "manager", "reviewer"), validate(approvalDecisionSchema), async (req, res) => {
  const { businessId, userId } = authOf(req);
  const { decision } = req.body as ApprovalDecision;
  const { users } = await collections();
  const user = await users.findOne({ _id: userId, businessId }, { projection: { name: 1 } });
  const r = await decide(idParam(req.params.id, "Approval"), decision, { businessId, userId, name: user?.name ?? "Team" });
  if (!r.ok && r.reason === "not_found") throw notFound("Approval");
  if (!r.ok) throw new AppError(409, "already_decided", "Someone has already decided this request");
  res.json({ approval: toApproval(r.approval) } satisfies ApprovalResponse);
});
