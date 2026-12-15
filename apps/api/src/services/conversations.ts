/**
 * Day 12: saving website chats for the Inbox.
 *
 * Two writes per question:
 *   1. saveQuestion  BEFORE the agent answers: the question is kept even if
 *                    the answer then fails (the owner should see it).
 *   2. saveReply     AFTER the answer (or the failure): the reply text, whether
 *                    it was answered, which sources it cited.
 *
 * Both are single atomic updates ($push + $inc + $set in one operation), so
 * two questions arriving at the same moment can't overwrite each other.
 */
import { MongoServerError, type ObjectId } from "mongodb";
import { detectLanguage, MAX_CONVERSATION_MESSAGES, type AgentSource } from "@wakeel/shared";
import { collections, type MessageDoc } from "../db/collections.js";

/** Where a conversation lives: which business, and the widget's "cv_…" id. */
export interface ConversationRef {
  businessId: ObjectId;
  publicId: string;
}

/** What the agent did with one question (built by streamAgentAnswer). */
export interface AgentReply {
  text: string;
  answered: boolean;
  /** Only the sources the reply cited. */
  sources: AgentSource[];
  error?: string;
  /** Day 13: tools the agent ran (names only). */
  tools?: string[];
}

const DUPLICATE_KEY = 11000;

export async function saveQuestion(ref: ConversationRef, text: string, origin: string | null): Promise<void> {
  const { conversations } = await collections();
  const at = new Date();
  const message: MessageDoc = { role: "user", text, at };
  const update = () =>
    conversations.updateOne(
      ref,
      {
        // Only when the conversation is NEW (the visitor's first question).
        $setOnInsert: { channel: "widget", origin, startedAt: at, unanswered: 0 },
        // $slice keeps only the newest messages, so the document can't grow forever.
        $push: { messages: { $each: [message], $slice: -MAX_CONVERSATION_MESSAGES } },
        $inc: { messageCount: 1 },
        $set: { language: detectLanguage(text), lastMessage: { role: "user", text, at }, unread: true, updatedAt: at },
      },
      { upsert: true }, // "update it, or create it if it doesn't exist yet"
    );
  try {
    await update();
  } catch (err) {
    // Two first questions at the same moment: both tried to CREATE it, the
    // unique index let one win. The other one now simply updates it.
    if (err instanceof MongoServerError && err.code === DUPLICATE_KEY) await update();
    else throw err;
  }
}

/** Never throws: the visitor already has the answer; a failed save is only logged. */
export async function saveReply(ref: ConversationRef, reply: AgentReply): Promise<void> {
  try {
    const { conversations } = await collections();
    const at = new Date();
    const message: MessageDoc = {
      role: "assistant",
      text: reply.text,
      at,
      answered: reply.answered,
      ...(reply.sources.length > 0 && { sources: reply.sources.map(({ n, source, sourceName, page }) => ({ n, source, sourceName, page })) }),
      ...(reply.error && { error: reply.error }),
      ...(reply.tools?.length && { tools: reply.tools }),
    };
    await conversations.updateOne(ref, {
      $push: { messages: { $each: [message], $slice: -MAX_CONVERSATION_MESSAGES } },
      $inc: { messageCount: 1, unanswered: !reply.answered && !reply.error ? 1 : 0 },
      $set: { lastMessage: { role: "assistant", text: reply.text, at }, updatedAt: at },
    });
  } catch (err) {
    console.error("could not save the agent's reply:", err instanceof Error ? err.message : err);
  }
}
