/**
 * /api/agent: the support agent (Day 10).
 *
 *   POST /api/agent/chat   { messages }  →  text/event-stream   any role (dashboard "Test the agent")
 *
 * The streaming itself lives in services/agentReply.ts, shared with the
 * public website widget (routes/widget.ts, Day 11).
 */
import { Router } from "express";
import { agentChatSchema, type AgentChatInput } from "@wakeel/shared";
import { authOf, requireAuth, sameOrigin } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { streamAgentAnswer } from "../services/agentReply.js";

export const agentRouter = Router();
agentRouter.use(sameOrigin, requireAuth);

agentRouter.post("/chat", validate(agentChatSchema), async (req, res) => {
  const { messages } = req.body as AgentChatInput;
  await streamAgentAnswer(req, res, authOf(req).businessId, messages);
});
