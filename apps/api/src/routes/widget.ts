/**
 * /api/widget: the PUBLIC side of the website chat widget (Day 11).
 * No login: anyone visiting the business's website uses these.
 *
 *   GET  /api/widget/:key        name, logo, colour, greeting   (cached 60 s)
 *   POST /api/widget/:key/chat   { messages } → the agent's answer, streamed (SSE)
 *   GET  /api/widget/:key/conversations/:cvId?after=…   Day 18: the team's replies (while a person has the chat)
 *                                                        Day 19: also the answer to a request on the Approvals page
 *
 * Who is the business? The KEY in the URL (from the embed tag), never a
 * login. The key is public, so two rules keep it from being abused:
 *   1. Allowed websites: if the owner listed some, a browser request from any
 *      other website is refused (403). Browsers always send the page's Origin
 *      and a page can't fake it. (A script outside a browser can, so this
 *      stops other WEBSITES, not bots: rate limits come on Day 26.)
 *   2. It can only do what a visitor can: ask the agent. Nothing to read or change.
 *
 * Day 12: with a `conversationId` ("cv_…", made by the widget) the question
 * and the answer are saved for the dashboard's Inbox (services/conversations.ts).
 *
 * Day 18: if the chat is with the TEAM (needs_human / human), the AI is paused:
 * the question is saved for the Inbox and the visitor gets a short notice
 * (only while nobody has answered yet), no AI answer. The widget then asks
 * every few seconds for the team's replies. The cv_ id is the visitor's
 * secret (128 random bits), so only they can read their chat's replies.
 *
 * CORS: these routes answer to every website (app.ts gives them their own
 * cors({ origin: "*" })), WITHOUT cookies. Rule 1 is the real filter.
 */
import { Router, type Request } from "express";
import { AIProviderError } from "@wakeel/ai";
import { agentChatSchema, CONVERSATION_ID_PATTERN, detectLanguage, WIDGET_KEY_PATTERN, type AgentChatInput, type AgentDone, type WidgetConfig, type WidgetConversationUpdate } from "@wakeel/shared";
import { ai } from "../services/ai.js";
import { chatState, handoverNotice } from "../services/handover.js";
import { hasPending } from "../services/approvals.js";
import { appOrigins } from "../config/env.js";
import { collections } from "../db/collections.js";
import { AppError, notFound } from "../lib/errors.js";
import { toWidgetConfig } from "../lib/present.js";
import { loadAgentSettings } from "../services/agentSettings.js";
import { validate } from "../middleware/validate.js";
import { streamAgentAnswer } from "../services/agentReply.js";
import { saveQuestion, saveReply, type ConversationRef } from "../services/conversations.js";

export const widgetRouter = Router();

/** The business behind a widget key, after the "allowed websites" check. */
async function businessForWidget(req: Request) {
  const key = String(req.params.key);
  if (!WIDGET_KEY_PATTERN.test(key)) throw notFound("Widget");
  const { businesses } = await collections();
  const business = await businesses.findOne({ "widget.key": key });
  if (!business) throw notFound("Widget");

  const allowed = business.widget?.allowedOrigins ?? [];
  const origin = req.get("origin");
  // Our own dashboard (its test page) is always allowed.
  if (origin && allowed.length > 0 && !allowed.includes(origin) && !appOrigins.includes(origin)) {
    throw new AppError(403, "origin_not_allowed", "This website is not allowed to use this chat");
  }
  return business;
}

widgetRouter.get("/:key", async (req, res) => {
  const business = await businessForWidget(req);
  // Browsers may reuse it for a minute: a colour change shows up within 60 s.
  // Vary: Origin, because the answer depends on which website asks (rule 1).
  res.set({ "Cache-Control": "public, max-age=60", Vary: "Origin" });
  const agent = await loadAgentSettings(business._id); // Day 14: the agent's name + avatar for the header
  res.json(toWidgetConfig(business, agent) satisfies WidgetConfig);
});

widgetRouter.post("/:key/chat", validate(agentChatSchema), async (req, res) => {
  const business = await businessForWidget(req);
  const { messages, conversationId } = req.body as AgentChatInput;
  if (!conversationId) return streamAgentAnswer(req, res, business._id, messages, { channel: "widget" });

  // Day 12: save the question first, then the reply (or the failure).
  const ref: ConversationRef = { businessId: business._id, publicId: conversationId };
  const question = messages[messages.length - 1].content;
  const state = await chatState(ref);
  await saveQuestion(ref, question, req.get("origin") ?? null);

  // Day 18: the team has this chat → no AI. Saved above for the Inbox; the visitor gets a notice.
  if (state && state.status !== "ai") {
    const text = state.status === "needs_human" ? handoverNotice(detectLanguage(question), business.phone) : "";
    res.status(200).set({ "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" });
    const done: AgentDone = { answered: true, noAnswer: null, citations: [], provider: ai.provider, model: ai.model, usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 }, firstTokenMs: 0, ms: 0, tools: [], handedOver: true };
    if (text) res.write(`event: delta\ndata: ${JSON.stringify({ text })}\n\n`);
    res.write(`event: done\ndata: ${JSON.stringify(done)}\n\n`);
    res.end();
    return;
  }

  const meta = { channel: "widget" as const, conversationPublicId: conversationId, previousMiss: state?.lastAnswerMissed ?? false, businessPhone: business.phone };
  try {
    await streamAgentAnswer(req, res, business._id, messages, meta, (reply) => saveReply(ref, reply));
  } catch (err) {
    // Failed BEFORE the stream started (AI busy, search down…): the visitor
    // gets a normal JSON error, and the Inbox shows that this question got no answer.
    await saveReply(ref, { text: "", answered: false, sources: [], error: errorCode(err) });
    throw err;
  }
});

/**
 * Day 18: the team's replies after `after` (ISO time), and who has the chat.
 * Not cached: it changes as the team writes. Unknown chat → status "ai", no
 * messages (the same answer as a chat that was never handed over: nothing to learn).
 */
widgetRouter.get("/:key/conversations/:cvId", async (req, res) => {
  const business = await businessForWidget(req);
  const cvId = String(req.params.cvId);
  if (!CONVERSATION_ID_PATTERN.test(cvId)) throw notFound("Conversation");
  const after = new Date(typeof req.query.after === "string" ? req.query.after : 0);
  const since = Number.isNaN(after.getTime()) ? new Date(0) : after;
  const { conversations } = await collections();
  const c = await conversations.findOne({ businessId: business._id, publicId: cvId }, { projection: { status: 1, messages: { $slice: -50 } } });
  res.set("Cache-Control", "no-store");
  res.json({
    status: c?.status ?? "ai",
    messages: (c?.messages ?? []).filter((m) => m.role === "staff" && m.at > since).map((m) => ({ text: m.text, at: m.at.toISOString(), author: m.author ?? "" })),
    waiting: c ? await hasPending(business._id, cvId) : false, // Day 19: an approval still to come
  } satisfies WidgetConversationUpdate);
});

/** The same code the visitor gets from errorHandler, for the Inbox. */
function errorCode(err: unknown): string {
  if (err instanceof AppError) return err.code;
  if (err instanceof AIProviderError) return err.upstreamStatus === 429 || err.upstreamStatus === 503 ? "ai_busy" : "ai_provider_error";
  return "server_error";
}
