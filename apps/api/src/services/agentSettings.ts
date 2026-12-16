/**
 * Day 14: read and save a business's agent settings (the Agent Builder).
 *
 * Defaults on read (like the Day 6 settings): a business that never opened
 * the Agents page has no `agents` document, and gets defaultAgentSettings().
 * Each tool switch is merged on its own, so a tool added on a later day is
 * ON for existing agents until the owner switches it off.
 */
import type { ObjectId } from "mongodb";
import { AGENT_TOOLS, defaultAgentSettings, type AgentSettings, type AgentSettingsResponse } from "@wakeel/shared";
import { collections, type AgentDoc } from "../db/collections.js";

function toSettings(doc: AgentDoc | null): AgentSettings {
  const d = defaultAgentSettings();
  if (!doc) return d;
  return {
    name: doc.name,
    avatar: doc.avatar,
    tone: doc.tone,
    language: doc.language,
    instructions: doc.instructions,
    tools: Object.fromEntries(AGENT_TOOLS.map((t) => [t, doc.tools?.[t] ?? d.tools[t]])) as AgentSettings["tools"],
  };
}

export async function loadAgentSettings(businessId: ObjectId): Promise<AgentSettings> {
  const { agents } = await collections();
  return toSettings(await agents.findOne({ businessId }));
}

export async function loadAgentResponse(businessId: ObjectId): Promise<AgentSettingsResponse> {
  const { agents } = await collections();
  const doc = await agents.findOne({ businessId });
  return { agent: { ...toSettings(doc), updatedAt: doc?.updatedAt.toISOString() ?? null } };
}

/** Replace the whole settings (already checked by zod). One upsert: creates the document on the first save. */
export async function saveAgentSettings(businessId: ObjectId, userId: ObjectId, input: AgentSettings): Promise<AgentSettingsResponse> {
  const { agents } = await collections();
  const now = new Date();
  const doc = await agents.findOneAndUpdate(
    { businessId }, // ← the tenant filter
    { $set: { ...input, updatedAt: now, updatedBy: userId }, $setOnInsert: { createdAt: now } },
    { upsert: true, returnDocument: "after" },
  );
  return { agent: { ...toSettings(doc), updatedAt: now.toISOString() } };
}
