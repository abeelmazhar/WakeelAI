/**
 * /api/agent: the support agent (Day 10) and its settings (Day 14).
 *
 *   POST /api/agent/chat      { messages }  →  text/event-stream   any role (dashboard "Test the agent")
 *   GET  /api/agent/settings  the Agent Builder settings           any role
 *   PUT  /api/agent/settings  save them (whole object)             owner, manager
 *
 * The streaming itself lives in services/agentReply.ts, shared with the
 * public website widget (routes/widget.ts, Day 11). Like /api/business there
 * is no :id: the agent is always the one of the logged-in user's business.
 */
import { Router } from "express";
import { agentChatSchema, agentSettingsSchema, type AgentChatInput, type AgentSettings, type AgentSettingsResponse } from "@wakeel/shared";
import { authOf, requireAuth, requireRole, sameOrigin } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { streamAgentAnswer } from "../services/agentReply.js";
import { loadAgentResponse, saveAgentSettings } from "../services/agentSettings.js";

export const agentRouter = Router();
agentRouter.use(sameOrigin, requireAuth);

agentRouter.post("/chat", validate(agentChatSchema), async (req, res) => {
  const { messages } = req.body as AgentChatInput;
  await streamAgentAnswer(req, res, authOf(req).businessId, messages, { channel: "test" });
});

agentRouter.get("/settings", async (req, res) => {
  res.json((await loadAgentResponse(authOf(req).businessId)) satisfies AgentSettingsResponse);
});

agentRouter.put("/settings", requireRole("owner", "manager"), validate(agentSettingsSchema), async (req, res) => {
  const { businessId, userId } = authOf(req);
  res.json((await saveAgentSettings(businessId, userId, req.body as AgentSettings)) satisfies AgentSettingsResponse);
});
