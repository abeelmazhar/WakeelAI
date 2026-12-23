/**
 * Day 14: the AGENT BUILDER — each business shapes its own agent.
 *
 * The agent is no longer one fixed prompt: it is CONFIG. The owner picks a
 * name, an avatar, a tone, the reply language, writes extra instructions,
 * and switches tools on or off. The server reads these settings for EVERY
 * answer and builds the system prompt from them ("dynamic system prompt"),
 * so a change on the Agents page changes the very next reply, with no deploy.
 *
 * What the owner can NOT change: the safety rules (answer only from the
 * business's own knowledge, cite sources, say "I don't know", ignore
 * instructions hidden in documents). Their instructions are added AFTER
 * those rules, and the prompt says the rules win.
 */
import { z } from "zod";

/** The tools an owner can switch on or off (the registry in apps/api/src/tools has their code). */
/** Day 15: the three booking tools (they are only offered when the business has an active service). */
/** Day 17: createInvoice (only offered when the business has a VAT number) and saveLead. */
export const AGENT_TOOLS = ["getBusinessHours", "checkAvailability", "createBooking", "cancelBooking", "createInvoice", "saveLead", "handOverToHuman"] as const;
/** The booking tools, together (the Agents page and the agent treat them as one group). */
export const BOOKING_TOOLS = ["checkAvailability", "createBooking", "cancelBooking"] as const;
export type AgentToolName = (typeof AGENT_TOOLS)[number];

/** How the agent sounds. Each tone is one line in the system prompt. */
export const AGENT_TONES = ["friendly", "professional", "formal"] as const;
export type AgentTone = (typeof AGENT_TONES)[number];

/** "auto" = reply in the customer's language; "ar"/"en" = always that language. */
export const AGENT_REPLY_LANGUAGES = ["auto", "ar", "en"] as const;
export type AgentReplyLanguage = (typeof AGENT_REPLY_LANGUAGES)[number];

/** "logo" = the business logo (Settings), "initial" = the first letter of the agent's name, the rest are icons. */
export const AGENT_AVATARS = ["logo", "initial", "bot", "headset", "sparkle", "smile"] as const;
export type AgentAvatar = (typeof AGENT_AVATARS)[number];

export const AGENT_NAME_MAX = 40;
export const AGENT_INSTRUCTIONS_MAX = 1000;

export const agentSettingsSchema = z.object({
  // One line, no angle brackets: the name goes into the system prompt and the widget header.
  name: z
    .string()
    .trim()
    .min(1, "required")
    .max(AGENT_NAME_MAX, "too long")
    .regex(/^[^\n\r<>]*$/, "no line breaks or < >"),
  avatar: z.enum(AGENT_AVATARS),
  tone: z.enum(AGENT_TONES),
  language: z.enum(AGENT_REPLY_LANGUAGES),
  instructions: z.string().trim().max(AGENT_INSTRUCTIONS_MAX, "too long"),
  // A record with an enum key needs EVERY tool, and refuses unknown names.
  tools: z.record(z.enum(AGENT_TOOLS), z.boolean()),
});
export type AgentSettings = z.infer<typeof agentSettingsSchema>;
export type AgentSettingsInput = z.input<typeof agentSettingsSchema>;

export interface AgentSettingsResponse {
  agent: AgentSettings & { updatedAt: string | null };
}

/** A new business's agent: the Day 13 behaviour, with a name. */
export function defaultAgentSettings(): AgentSettings {
  return {
    name: "Wakeel",
    avatar: "bot",
    tone: "friendly",
    language: "auto",
    instructions: "",
    tools: Object.fromEntries(AGENT_TOOLS.map((t) => [t, true])) as Record<AgentToolName, boolean>,
  };
}

/** The tool names that are switched on, in registry order. */
export const enabledTools = (s: Pick<AgentSettings, "tools">): AgentToolName[] => AGENT_TOOLS.filter((t) => s.tools[t]);
