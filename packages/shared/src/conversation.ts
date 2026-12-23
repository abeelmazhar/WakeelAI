/**
 * Day 12: CONVERSATIONS. Every chat on a business's website is saved, so the
 * owner can read it later in the dashboard's Inbox.
 *
 * Who is "the same conversation"? The widget makes a random id ("cv_…") the
 * first time a visitor writes, keeps it in the browser tab, and sends it with
 * every question. The server saves each question and answer under
 * (business, that id). The id is 128 random bits, so nobody can guess another
 * visitor's id and write into their conversation.
 *
 * The dashboard never sees that id: it uses the conversation's database id.
 */
import { z } from "zod";

/** "cv_" + 16–64 URL-safe characters (the widget makes 22: 128 random bits). */
export const CONVERSATION_ID_PATTERN = /^cv_[A-Za-z0-9_-]{16,64}$/;

/** Where the conversation happened. Only the website widget today; WhatsApp comes on Day 28. */
export type ConversationChannel = "widget";

/**
 * Day 18: WHO is answering this chat.
 *   ai           the agent answers (every chat starts here)
 *   needs_human  the agent (or a rule) asked for a person; the AI is paused, the customer waits
 *   human        a staff member took it over and replies from the Inbox
 * "Give back to AI" returns it to "ai".
 */
export const CONVERSATION_STATUSES = ["ai", "needs_human", "human"] as const;
export type ConversationStatus = (typeof CONVERSATION_STATUSES)[number];

/** Day 18: why a chat was handed over. "stuck" = the agent couldn't answer twice in a row. */
export const HANDOVER_REASONS = ["angry", "asked_for_human", "stuck"] as const;
export type HandoverReason = (typeof HANDOVER_REASONS)[number];

/** One message as the Inbox shows it. Day 18: "staff" = written by a team member in the Inbox. */
export interface ConversationMessage {
  role: "user" | "assistant" | "staff";
  text: string;
  at: string; // ISO time
  /** Staff only: the team member's name, shown to the customer too. */
  author?: string;
  /** Assistant only: false = the agent said "I don't have that information". */
  answered?: boolean;
  /** Assistant only: the sources the reply cited, so staff can check the answer. */
  sources?: { n: number; source: "document" | "faq"; sourceName: string; page: number | null }[];
  /** Assistant only: the reply failed (e.g. "ai_busy"), so the visitor got no answer. */
  error?: string;
  /** Day 13: tools the agent ran for this reply, e.g. ["getBusinessHours"]. */
  tools?: string[];
}

/** A conversation in the Inbox LIST (no messages: the list must stay small). */
export interface ConversationSummary {
  id: string;
  /** A short code for the visitor, e.g. "7F3A" → "Visitor 7F3A" (no personal data is collected). */
  visitor: string;
  channel: ConversationChannel;
  /** The website it came from (the browser's Origin), e.g. "https://clinic.sa". */
  origin: string | null;
  language: "ar" | "en";
  messageCount: number;
  lastMessage: { role: "user" | "assistant" | "staff"; text: string; at: string };
  /** How many questions the agent could NOT answer: the ones worth an FAQ. */
  unanswered: number;
  /** New messages since someone on the team last opened it. */
  unread: boolean;
  startedAt: string;
  updatedAt: string;
  /** Day 18: who answers now (old chats: "ai"). */
  status: ConversationStatus;
  /** Day 18: the last handover: why, when, and the agent's one-line summary for the team. */
  handover: { reason: HandoverReason; at: string; summary: string | null } | null;
  /** Day 18: the team member who took it over (status "human"). */
  assignee: { id: string; name: string } | null;
}

export interface ConversationDetail extends ConversationSummary {
  messages: ConversationMessage[];
}

export const CONVERSATION_FILTERS = ["all", "unread", "unanswered", "needs_human"] as const;
export type ConversationFilter = (typeof CONVERSATION_FILTERS)[number];

/** GET /api/conversations?filter=…&cursor=…&limit=… (query string, so numbers arrive as text). */
export const conversationListQuerySchema = z.object({
  filter: z.enum(CONVERSATION_FILTERS).default("all"),
  cursor: z.string().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type ConversationListQuery = z.infer<typeof conversationListQuerySchema>;

export interface ConversationsResponse {
  conversations: ConversationSummary[];
  /** Pass it back as ?cursor= for the next (older) page; null = no more. */
  nextCursor: string | null;
  /** How many conversations have unread messages (the badge in the menu). */
  unreadCount: number;
  /** Day 18: how many wait for a person (status "needs_human"). */
  needsHumanCount: number;
}

export interface ConversationResponse {
  conversation: ConversationDetail;
}

/** Day 18: a team member's reply from the Inbox. */
export const staffReplySchema = z.object({
  text: z.string().trim().min(1, "message is empty").max(2000, "message is too long (max 2000 characters)"),
});
export type StaffReplyInput = z.infer<typeof staffReplySchema>;

/**
 * Day 18: what the website widget fetches while a person handles the chat
 * (GET /api/widget/:key/conversations/:cvId?after=…): the status, and the
 * team's replies after the given time. Only staff messages: the visitor
 * already has their own words and the agent's.
 */
export interface WidgetConversationUpdate {
  status: ConversationStatus;
  messages: { text: string; at: string; author: string }[];
  /** Day 19: a request from this chat is still waiting on the Approvals page. */
  waiting?: boolean;
}

/** Messages kept per conversation. Older ones are dropped (a chat that long is almost certainly a bot). */
export const MAX_CONVERSATION_MESSAGES = 200;
