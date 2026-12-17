/**
 * /api/widget: the PUBLIC side of the website chat widget (Day 11).
 * No login: anyone visiting the business's website uses these.
 *
 *   GET  /api/widget/:key        name, logo, colour, greeting   (cached 60 s)
 *   POST /api/widget/:key/chat   { messages } → the agent's answer, streamed (SSE)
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
 * CORS: these routes answer to every website (app.ts gives them their own
 * cors({ origin: "*" })), WITHOUT cookies. Rule 1 is the real filter.
 */
import { Router, type Request } from "express";
import { AIProviderError } from "@wakeel/ai";
import { agentChatSchema, WIDGET_KEY_PATTERN, type AgentChatInput, type WidgetConfig } from "@wakeel/shared";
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
  await saveQuestion(ref, messages[messages.length - 1].content, req.get("origin") ?? null);
  try {
    await streamAgentAnswer(req, res, business._id, messages, { channel: "widget", conversationPublicId: conversationId }, (reply) => saveReply(ref, reply));
  } catch (err) {
    // Failed BEFORE the stream started (AI busy, search down…): the visitor
    // gets a normal JSON error, and the Inbox shows that this question got no answer.
    await saveReply(ref, { text: "", answered: false, sources: [], error: errorCode(err) });
    throw err;
  }
});

/** The same code the visitor gets from errorHandler, for the Inbox. */
function errorCode(err: unknown): string {
  if (err instanceof AppError) return err.code;
  if (err instanceof AIProviderError) return err.upstreamStatus === 429 || err.upstreamStatus === 503 ? "ai_busy" : "ai_provider_error";
  return "server_error";
}
