/**
 * Day 10: the SUPPORT AGENT. A customer asks; the agent answers ONLY from the
 * business's own documents and FAQs, says where the answer came from
 * ([1], [2]...), and says "I don't know" when the documents don't cover it.
 *
 * The reply is STREAMED as Server-Sent Events (SSE): small text pieces arrive
 * while the model is still writing, so the customer sees the first words in
 * about a second instead of waiting for the whole answer.
 *
 *   event: sources  → the numbered chunks the agent may use (sent FIRST)
 *   event: delta    → a piece of the reply text (many of these)
 *   event: done     → answered? which sources were cited? tokens, time
 *   event: error    → something failed AFTER the stream started
 *   event: tool     → (Day 13) the agent ran a tool, e.g. getBusinessHours
 */
import { z } from "zod";
import type { AIProviderName, TokenUsage } from "./index.js";
import { CONVERSATION_ID_PATTERN } from "./conversation.js";

/** How many chunks the agent reads per question (5 × ~500 chars ≈ 2,500 characters of context). */
export const AGENT_MAX_SOURCES = 5;
/**
 * The agent's own bar for "worth reading", LOWER than search's "strong match"
 * (SEARCH_MIN_SCORE = 0.8). Measured on Day 10 with the clinic guide:
 *   right answers in everyday Arabic   0.784–0.792  ("من الطبيب الذي يعالج العصب؟")
 *   off-topic but "sounds close"       0.761–0.817  ("Do you sell cars?" = 0.817!)
 *   clearly unrelated                  0.743–0.745  (write Python code, a poem)
 * The ranges overlap, so NO score can decide alone. The score is only a cheap
 * filter for clearly unrelated text (no model call, no tokens); everything
 * else goes to the model, which reads the chunks and refuses when the answer
 * isn't there. Missing a real question is worse than spending a few tokens.
 */
export const AGENT_MIN_SCORE = 0.75;
/** Only the recent part of the conversation is sent to the model (every message costs tokens). */
export const AGENT_MAX_HISTORY = 10;

const agentMessageSchema = z.object({
  // No "system" role: only our server writes the system prompt.
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1, "message is empty").max(2000, "message is too long (max 2000 characters)"),
});
export type AgentMessage = z.infer<typeof agentMessageSchema>;

export const agentChatSchema = z.object({
  messages: z
    .array(agentMessageSchema)
    .min(1, "send at least one message")
    .max(40, "too many messages (max 40)")
    .refine((m) => m.at(-1)?.role === "user", { message: "the last message must be the customer's" }),
  // Day 12: the website widget's conversation id ("cv_…"), so the server can
  // save the chat for the Inbox. The dashboard's test chat sends none (not saved).
  conversationId: z.string().regex(CONVERSATION_ID_PATTERN, "invalid conversation id").optional(),
});
export type AgentChatInput = z.infer<typeof agentChatSchema>;

/** One numbered source the agent was given. `n` is the number used in the reply: [n]. */
export interface AgentSource {
  n: number;
  source: "document" | "faq";
  sourceId: string;
  sourceName: string;
  page: number | null;
  text: string;
  score: number;
}

/** Why the agent did not answer from the documents (null = it did). */
export type AgentNoAnswer =
  | "no_sources" //  nothing scored ≥ AGENT_MIN_SCORE and no tools: we refuse WITHOUT calling the model
  | "not_in_sources"; // the model read the sources and replied with the "I don't know" sentence

export interface AgentDone {
  answered: boolean;
  noAnswer: AgentNoAnswer | null;
  /** The source numbers the reply cites, e.g. [1, 3]. Empty for a greeting (nothing to cite). */
  citations: number[];
  provider: AIProviderName;
  model: string;
  usage: TokenUsage;
  /** Time to the first piece of text (what the customer feels) and in total. */
  firstTokenMs: number | null;
  ms: number;
  /** Day 13: the tools the agent ran for this answer, in order (e.g. ["getBusinessHours"]). */
  tools: string[];
  /**
   * Day 18: the chat is now with the team (handed over in this answer, or
   * already waiting for / handled by a person). The widget then shows the
   * team's replies as they come.
   */
  handedOver?: boolean;
  /** Day 19: the agent sent a request to the team (Approvals): the widget asks for their answer. */
  approvalRequested?: boolean;
}

/** The events of the stream, as the client receives them (event name → data). */
export type AgentEvent =
  | { event: "sources"; data: { sources: AgentSource[]; language: "ar" | "en" } }
  | { event: "delta"; data: { text: string } }
  | { event: "done"; data: AgentDone }
  | { event: "error"; data: { code: string; message: string } }
  // Day 13: only the name and ok, never the tool's data (that stays on the server).
  | { event: "tool"; data: { name: string; ok: boolean } };

/**
 * The source numbers cited in a reply: "[1]", "[2][3]", "[1, 3]", "[١]"
 * (Arabic-Indic digits too). Only numbers 1..maxN are kept, in order, once.
 */
export function parseCitations(text: string, maxN: number): number[] {
  const found: number[] = [];
  for (const m of text.matchAll(/\[([\d٠-٩]+(?:\s*[,،]\s*[\d٠-٩]+)*)\]/g)) {
    for (const raw of m[1].split(/\s*[,،]\s*/)) {
      const n = Number(raw.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)));
      if (n >= 1 && n <= maxN && !found.includes(n)) found.push(n);
    }
  }
  return found;
}

/** "ar" if the text has Arabic letters, else "en". Good enough to pick the reply language. */
export function detectLanguage(text: string): "ar" | "en" {
  return /[؀-ۿ]/.test(text) ? "ar" : "en";
}
