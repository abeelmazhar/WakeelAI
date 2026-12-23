// Day 19: the Approvals queue.
//
// Some things the agent may do are risky (today: cancelling a booking; later:
// refunds and discounts). The agent does not do them itself: it files a
// REQUEST, which waits on the Approvals page until someone on the team presses
// Approve (then the server runs the action) or Reject (nothing happens).
// The customer is told the decision in their chat.
//
// Who decides: owners, managers AND reviewers (the reviewer role exists for this).
// Cancelling always needs approval: there is no switch (the business's choice).
import { z } from "zod";
import type { BookingChannel } from "./booking.js";

/** Actions that wait for a person. New risky tools add their name here. */
export const APPROVAL_ACTIONS = ["cancelBooking"] as const;
export type ApprovalAction = (typeof APPROVAL_ACTIONS)[number];

/**
 *  pending  → waiting for the team
 *  approved → a person said yes AND the action ran
 *  rejected → a person said no; nothing happened
 *  failed   → a person said yes but the action could not run any more
 *             (for example the booking was already cancelled or has passed)
 */
export const APPROVAL_STATUSES = ["pending", "approved", "rejected", "failed"] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const APPROVAL_FILTERS = ["pending", "done"] as const;
export type ApprovalFilter = (typeof APPROVAL_FILTERS)[number];

export interface ApprovalSummary {
  id: string;
  action: ApprovalAction;
  status: ApprovalStatus;
  /** What the customer asked for, ready to show: "Cancel BK-7Q4M2X · Cleaning · Thu 25 Dec, 17:00". */
  booking: { code: string; service: string; date: string; time: string } | null;
  customer: { name: string | null; phoneMasked: string | null };
  /** "widget" = a customer on the website; "test" = the dashboard's test chat. */
  channel: BookingChannel;
  requestedAt: string;
  decidedAt: string | null;
  decidedBy: { id: string; name: string } | null;
  /** Why it failed after Approve, in plain words. */
  failReason: string | null;
}

export interface ApprovalsResponse {
  approvals: ApprovalSummary[];
  pendingCount: number;
}

export interface ApprovalResponse {
  approval: ApprovalSummary;
}

export const APPROVAL_DECISIONS = ["approve", "reject"] as const;
export const approvalDecisionSchema = z.object({ decision: z.enum(APPROVAL_DECISIONS) });
export type ApprovalDecision = z.infer<typeof approvalDecisionSchema>;
