/**
 * Day 18: HANDOVER to a human (human-in-the-loop).
 *
 *   ai ──(angry / asks for a person / stuck twice)──▶ needs_human ──(Take over)──▶ human
 *    ▲                                                                              │
 *    └──────────────────────────────(Give back to AI)───────────────────────────────┘
 *
 * Who moves a chat:
 *   - the AGENT, with the handOverToHuman tool (angry, asked for a person);
 *   - a SERVER RULE: two "I don't have that information" answers in a row
 *     (stuck). The model is not asked: the server sees it in the saved chat;
 *   - STAFF in the Inbox: Take over (also by just replying), Give back to AI.
 *
 * While the status is not "ai", the AI is PAUSED for that chat (your choice):
 * the customer's messages are saved for the team, and the agent answers
 * nothing. An upset customer gets a person, not more AI.
 *
 * Every change is ONE conditional update ("only if it is still ai"), so two
 * events at the same moment can't both win: e.g. two staff pressing Take
 * over: the database lets one through, the other gets "already taken".
 */
import type { Filter, ObjectId } from "mongodb";
import { MAX_CONVERSATION_MESSAGES, type HandoverReason, type Language } from "@wakeel/shared";
import { collections, type ConversationDoc, type MessageDoc } from "../db/collections.js";
import type { ConversationRef } from "./conversations.js";

/** Old chats have no status: they count as "ai". */
const WITH_AI: Filter<ConversationDoc> = { status: { $nin: ["needs_human", "human"] } };

/**
 * Moves the chat to "needs_human" if the AI still has it. Returns false when a
 * person already has it (or asked for it): nothing changes then.
 */
export async function requestHuman(ref: ConversationRef, reason: HandoverReason, summary: string | null, now = new Date()): Promise<boolean> {
  const { conversations } = await collections();
  const r = await conversations.updateOne(
    { ...ref, ...WITH_AI },
    { $set: { status: "needs_human", handover: { reason, at: now, summary }, unread: true, updatedAt: now }, $unset: { assignee: "" } },
  );
  return r.modifiedCount === 1;
}

/** What the widget route needs before it answers: who has the chat, and did the agent's last answer miss? */
export async function chatState(ref: ConversationRef): Promise<{ status: ConversationDoc["status"]; lastAnswerMissed: boolean } | null> {
  const { conversations } = await collections();
  const c = await conversations.findOne(ref, { projection: { status: 1, messages: { $slice: -6 } } });
  if (!c) return null;
  const lastAgent = [...c.messages].reverse().find((m) => m.role !== "user");
  return { status: c.status ?? "ai", lastAnswerMissed: lastAgent?.role === "assistant" && lastAgent.answered === false && !lastAgent.error };
}

/** What the customer reads when the team has the chat. The business phone, if set, so they aren't stuck waiting. */
export function handoverNotice(language: Language, phone?: string): string {
  const local = phone?.replace(/^\+966/, "0");
  return language === "ar"
    ? `شكراً لك، سيرد عليك أحد أعضاء فريقنا هنا في أقرب وقت.${local ? ` ويمكنك أيضاً الاتصال بنا على ${local}.` : ""}`
    : `Thank you. A member of our team will reply here as soon as possible.${local ? ` You can also call us on ${local}.` : ""}`;
}

export type StaffResult = { ok: true; conversation: ConversationDoc } | { ok: false; reason: "not_found" | "taken"; by?: string };

interface Staff {
  businessId: ObjectId;
  userId: ObjectId;
  name: string;
}

/**
 * Take over: allowed when the AI has it, when it waits for a person, or when
 * this same person already has it (pressing twice is fine). Not when someone
 * ELSE has it: they are already talking to the customer.
 */
export async function takeOver(id: ObjectId, staff: Staff, now = new Date()): Promise<StaffResult> {
  const { conversations } = await collections();
  const updated = await conversations.findOneAndUpdate(
    { _id: id, businessId: staff.businessId, $or: [{ status: { $ne: "human" } }, { "assignee.userId": staff.userId }] },
    { $set: { status: "human", assignee: { userId: staff.userId, name: staff.name }, unread: false, updatedAt: now } },
    { returnDocument: "after" },
  );
  if (updated) return { ok: true, conversation: updated };
  return whyNot(id, staff.businessId);
}

/** A reply from the Inbox. Replying takes the chat over first (a person is now talking). */
export async function staffReply(id: ObjectId, staff: Staff, text: string, now = new Date()): Promise<StaffResult> {
  const taken = await takeOver(id, staff, now);
  if (!taken.ok) return taken;
  const { conversations } = await collections();
  const message: MessageDoc = { role: "staff", text, at: now, authorId: staff.userId, author: staff.name };
  const updated = await conversations.findOneAndUpdate(
    { _id: id, businessId: staff.businessId, "assignee.userId": staff.userId },
    {
      $push: { messages: { $each: [message], $slice: -MAX_CONVERSATION_MESSAGES } },
      $inc: { messageCount: 1 },
      $set: { lastMessage: { role: "staff", text, at: now }, unread: false, updatedAt: now },
    },
    { returnDocument: "after" },
  );
  return updated ? { ok: true, conversation: updated } : whyNot(id, staff.businessId);
}

/** Give back to AI: anyone on the team (owner/manager) may do it; the agent answers the next message again. */
export async function releaseToAi(id: ObjectId, businessId: ObjectId, now = new Date()): Promise<StaffResult> {
  const { conversations } = await collections();
  const updated = await conversations.findOneAndUpdate(
    { _id: id, businessId },
    { $set: { status: "ai", updatedAt: now }, $unset: { assignee: "" } },
    { returnDocument: "after" },
  );
  return updated ? { ok: true, conversation: updated } : { ok: false, reason: "not_found" };
}

async function whyNot(id: ObjectId, businessId: ObjectId): Promise<StaffResult> {
  const { conversations } = await collections();
  const c = await conversations.findOne({ _id: id, businessId }, { projection: { assignee: 1 } });
  return c ? { ok: false, reason: "taken", by: c.assignee?.name } : { ok: false, reason: "not_found" };
}
