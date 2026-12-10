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
 * CORS: these routes answer to every website (app.ts gives them their own
 * cors({ origin: "*" })), WITHOUT cookies. Rule 1 is the real filter.
 */
import { Router, type Request } from "express";
import { agentChatSchema, WIDGET_KEY_PATTERN, type AgentChatInput, type WidgetConfig } from "@wakeel/shared";
import { appOrigins } from "../config/env.js";
import { collections } from "../db/collections.js";
import { AppError, notFound } from "../lib/errors.js";
import { toWidgetConfig } from "../lib/present.js";
import { validate } from "../middleware/validate.js";
import { streamAgentAnswer } from "../services/agentReply.js";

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
  res.json(toWidgetConfig(business) satisfies WidgetConfig);
});

widgetRouter.post("/:key/chat", validate(agentChatSchema), async (req, res) => {
  const business = await businessForWidget(req);
  const { messages } = req.body as AgentChatInput;
  await streamAgentAnswer(req, res, business._id, messages);
});
