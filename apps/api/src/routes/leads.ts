/**
 * Day 17: leads, the customers who asked the team to contact them.
 *
 *   GET   /api/leads           newest first                      any role
 *   PATCH /api/leads/:id       { status: "new" | "contacted" }   owner, manager
 *
 * Leads are SAVED by the agent (tools/invoices.ts → saveLead); the team
 * calls them and marks them as contacted.
 */
import { Router } from "express";
import { leadStatusSchema, type LeadResponse, type LeadStatusInput, type LeadsResponse } from "@wakeel/shared";
import { collections } from "../db/collections.js";
import { notFound } from "../lib/errors.js";
import { idParam } from "../lib/params.js";
import { toLead } from "../lib/present.js";
import { authOf, requireAuth, requireRole, sameOrigin } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

export const leadsRouter = Router();
leadsRouter.use(sameOrigin, requireAuth);

const LIST_LIMIT = 200;

leadsRouter.get("/", async (req, res) => {
  const { leads } = await collections();
  const list = await leads.find({ businessId: authOf(req).businessId }).sort({ createdAt: -1 }).limit(LIST_LIMIT).toArray();
  res.json({ leads: list.map(toLead) } satisfies LeadsResponse);
});

leadsRouter.patch("/:id", requireRole("owner", "manager"), validate(leadStatusSchema), async (req, res) => {
  const { businessId, userId } = authOf(req);
  const { status } = req.body as LeadStatusInput;
  const { leads } = await collections();
  const updated = await leads.findOneAndUpdate(
    { _id: idParam(req.params.id, "Lead"), businessId }, // ← _id AND businessId
    { $set: { status, statusChangedBy: userId, updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!updated) throw notFound("Lead");
  res.json({ lead: toLead(updated) } satisfies LeadResponse);
});
