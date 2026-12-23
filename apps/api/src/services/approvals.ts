/**
 * Day 19: the Approvals queue (human-in-the-loop for RISKY actions).
 *
 *   agent: cancelBooking  ──▶  requestCancel()      a "pending" request, nothing cancelled yet
 *   team:  Approve        ──▶  decide("approve")    claim it, THEN cancel the booking
 *   team:  Reject         ──▶  decide("reject")     nothing happens to the booking
 *   both                  ──▶  tellCustomer()       a message in the customer's website chat
 *
 * Two rules the DATABASE keeps, not just the code:
 *  - One waiting request per booking (a unique index on pending requests only):
 *    a customer who asks three times gets one request, not three.
 *  - One decision per request: deciding is "update ONLY IF still pending". Two
 *    people pressing at the same moment: one wins, the other gets 409.
 */
import type { ObjectId } from "mongodb";
import { MAX_CONVERSATION_MESSAGES, maskPhones, type ApprovalDecision, type BookingChannel } from "@wakeel/shared";
import { collections, type ApprovalDoc, type BookingDoc, type MessageDoc } from "../db/collections.js";
import { cancel } from "./bookings.js";

export interface Decider {
  businessId: ObjectId;
  userId: ObjectId;
  name: string;
}

/** File a cancel request (or find the one already waiting for this booking). */
export async function requestCancel(
  b: BookingDoc,
  opts: { channel: BookingChannel; conversationPublicId?: string; now: Date },
): Promise<{ approval: ApprovalDoc; created: boolean }> {
  const { approvals } = await collections();
  const doc: Omit<ApprovalDoc, "_id"> = {
    businessId: b.businessId,
    action: "cancelBooking",
    status: "pending",
    bookingId: b._id,
    booking: { code: b.code, service: b.serviceName, date: b.date, time: b.time },
    customerName: b.customerName,
    phoneMasked: String(maskPhones(b.customerPhone, "customerPhone")),
    channel: opts.channel,
    ...(opts.conversationPublicId && { conversationPublicId: opts.conversationPublicId }),
    requestedAt: opts.now,
  };
  try {
    const r = await approvals.insertOne(doc as ApprovalDoc);
    return { approval: { ...doc, _id: r.insertedId } as ApprovalDoc, created: true };
  } catch (err) {
    if ((err as { code?: number }).code !== 11000) throw err;
    // Already waiting (the unique index said no): the same request, not a second one.
    const existing = await approvals.findOne({ businessId: b.businessId, bookingId: b._id, action: "cancelBooking", status: "pending" });
    if (!existing) throw err;
    return { approval: existing, created: false };
  }
}

export type DecideResult = { ok: true; approval: ApprovalDoc } | { ok: false; reason: "not_found" | "already_decided" };

export async function decide(id: ObjectId, decision: ApprovalDecision["decision"], by: Decider, now = new Date()): Promise<DecideResult> {
  const { approvals, bookings } = await collections();
  // 1. Claim it. Only ONE person can move it out of "pending".
  const claimed = await approvals.findOneAndUpdate(
    { _id: id, businessId: by.businessId, status: "pending" },
    { $set: { status: decision === "approve" ? "approved" : "rejected", decidedAt: now, decidedBy: { userId: by.userId, name: by.name } } },
    { returnDocument: "after" },
  );
  if (!claimed) {
    const exists = await approvals.countDocuments({ _id: id, businessId: by.businessId }, { limit: 1 });
    return { ok: false, reason: exists ? "already_decided" : "not_found" };
  }

  let result = claimed;
  // 2. Approve → NOW the action runs. If it can't any more, the request says why.
  if (decision === "approve") {
    const b = await bookings.findOne({ _id: claimed.bookingId, businessId: by.businessId });
    const failReason = !b || b.status !== "booked" ? "already_cancelled" : b.start <= now ? "already_started" : null;
    const done = !failReason && b ? await cancel(b, { kind: "customer", approvedBy: by.userId }) : null;
    if (!done) {
      result = (await approvals.findOneAndUpdate(
        { _id: id, businessId: by.businessId },
        { $set: { status: "failed", failReason: failReason ?? "already_cancelled" } },
        { returnDocument: "after" },
      ))!;
    }
  }

  await tellCustomer(result, by, now);
  return { ok: true, approval: result };
}

const TEXTS = {
  en: {
    approved: (a: ApprovalDoc) => `Your booking ${a.booking.code} (${a.booking.service}, ${a.booking.date} at ${a.booking.time}) is now cancelled.`,
    rejected: (a: ApprovalDoc) => `We could not cancel your booking ${a.booking.code} through the chat. It is still booked for ${a.booking.date} at ${a.booking.time}. Please contact us if you have any questions.`,
    failed: (a: ApprovalDoc) => `Your booking ${a.booking.code} could not be cancelled: it was already cancelled or has already started.`,
  },
  ar: {
    approved: (a: ApprovalDoc) => `تم إلغاء حجزك ${a.booking.code} (${a.booking.service}، ${a.booking.date} الساعة ${a.booking.time}).`,
    rejected: (a: ApprovalDoc) => `لم نتمكن من إلغاء حجزك ${a.booking.code} عبر المحادثة. ما زال الحجز قائماً في ${a.booking.date} الساعة ${a.booking.time}. تواصل معنا إذا كان لديك أي سؤال.`,
    failed: (a: ApprovalDoc) => `تعذّر إلغاء حجزك ${a.booking.code}: الحجز ملغى من قبل أو بدأ موعده.`,
  },
} as const;

/** The decision, as a message from the person who decided, in the customer's chat (and the Inbox). */
async function tellCustomer(a: ApprovalDoc, by: Decider, now: Date): Promise<void> {
  if (!a.conversationPublicId || a.status === "pending") return;
  const { conversations } = await collections();
  const c = await conversations.findOne({ businessId: a.businessId, publicId: a.conversationPublicId }, { projection: { language: 1 } });
  if (!c) return;
  const text = TEXTS[c.language === "ar" ? "ar" : "en"][a.status](a);
  const message: MessageDoc = { role: "staff", text, at: now, authorId: by.userId, author: by.name };
  await conversations.updateOne(
    { _id: c._id, businessId: a.businessId },
    { $push: { messages: { $each: [message], $slice: -MAX_CONVERSATION_MESSAGES } }, $inc: { messageCount: 1 }, $set: { lastMessage: { role: "staff", text, at: now }, updatedAt: now } },
  );
}

/** Does this chat have a request still waiting? (The widget keeps asking for news while it does.) */
export async function hasPending(businessId: ObjectId, conversationPublicId: string): Promise<boolean> {
  const { approvals } = await collections();
  return (await approvals.countDocuments({ businessId, conversationPublicId, status: "pending" }, { limit: 1 })) > 0;
}
