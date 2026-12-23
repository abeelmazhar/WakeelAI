// Types, validation schemas and constants shared by the web app, mobile app,
// widget, API and AI package.
//
// WHY a zod schema instead of only a TypeScript type?
//   A TypeScript type disappears when the code runs: it can't stop bad data
//   that arrives over the network. A zod schema is a real object that checks
//   data at runtime AND gives us the TypeScript type (z.infer), so the rule is
//   written once and both the frontend and the backend use the same one.
import { z, type core } from "zod";

// Day 6: business profile, working hours, Ramadan/Eid periods.
export * from "./business.js";
export * from "./knowledge.js";
// Day 10: the support agent (RAG chat with citations, streamed).
export * from "./agent.js";
// Day 14: the Agent Builder (name, avatar, tone, language, instructions, tools).
export * from "./agentSettings.js";
export * from "./avatars.js";
export * from "./widget.js";
// Day 12: saved conversations (the Inbox).
export * from "./conversation.js";
// Day 15: services, slots and bookings
export * from "./booking.js";
// Day 16: the Action Log (every tool call the agent makes)
export * from "./actionLog.js";
// Day 17: VAT invoices and leads
export * from "./invoice.js";
// Day 19: approvals for risky actions
export * from "./approval.js";

export const APP_NAME = "Wakeel AI";

// ── Chat ──────────────────────────────────────────────────────

export const chatRoleSchema = z.enum(["user", "assistant", "system"]);
export type ChatRole = z.infer<typeof chatRoleSchema>;

export const chatMessageSchema = z.object({
  role: chatRoleSchema,
  // Limit the size: a huge message costs tokens (money) and can be used to attack the model.
  content: z.string().trim().min(1, "message is empty").max(4000, "message is too long (max 4000 characters)"),
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const chatRequestSchema = z.object({
  // Keep only the recent part of a conversation: every message is re-sent (and billed) on each request.
  messages: z.array(chatMessageSchema).min(1, "send at least one message").max(30, "too many messages (max 30)"),
});
export type ChatRequest = z.infer<typeof chatRequestSchema>;

export interface TokenUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
}

export interface ChatResponse {
  reply: string;
  provider: AIProviderName;
  model: string;
  usage: TokenUsage;
  ms: number;
}

// ── AI providers ──────────────────────────────────────────────

/** "echo" needs no key: it repeats the message, so the app runs with zero setup. */
export const AI_PROVIDERS = ["gemini", "groq", "ollama", "echo"] as const;
export type AIProviderName = (typeof AI_PROVIDERS)[number];

/**
 * Day 8: who turns text into embeddings (vectors). Separate from the chat
 * provider: Groq can answer while Gemini embeds. "none" = search is off.
 */
export const EMBEDDING_PROVIDERS = ["gemini", "ollama", "none"] as const;
export type EmbeddingProviderName = (typeof EMBEDDING_PROVIDERS)[number];

// ── Health ────────────────────────────────────────────────────

export type DbStatus = "connected" | "not_configured" | "error";

export interface HealthResponse {
  status: "ok" | "degraded";
  service: string;
  version: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  ai: { provider: AIProviderName; model: string };
  embeddings: { provider: EmbeddingProviderName; model: string | null; dimensions: number };
  db: { status: DbStatus; latencyMs?: number };
}

// ── Errors ────────────────────────────────────────────────────

/** Every error the API returns has this one shape, so clients handle errors in one place. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    requestId?: string;
    details?: unknown;
  };
}

/**
 * One problem with one field of a request body (code "validation_error").
 * `message` is English for humans; `rule` + `params` are stable so a client
 * can show the message in ANY language (Day 5: the Arabic dashboard).
 */
export type ValidationRule =
  | "required"
  | "too_small"
  | "too_big"
  | "invalid_email"
  | "invalid"
  // Day 6 (settings): custom checks
  | "invalid_phone"
  | "invalid_time"
  | "invalid_date"
  | "time_order"
  | "overlap"
  | "overnight_last"
  | "required_shift"
  | "date_order"
  | "period_too_long"
  | "period_overlap"
  // Day 11 (widget): a website in the allowed list
  | "invalid_origin"
  // Day 17 (settings): the VAT number
  | "invalid_vat";
export interface FieldIssue {
  field: string;
  message: string;
  rule: ValidationRule;
  params?: { minimum?: number; maximum?: number };
}

/**
 * Day 5 (moved here on Day 6 so the dashboard can use it too): turn zod's issue into a small, stable "rule" the dashboard can
 * translate (Arabic/English). The English `message` stays for API users.
 */
export function toFieldIssue(issue: core.$ZodIssue): FieldIssue {
  const field = issue.path.join(".") || "(body)";
  let rule: ValidationRule = "invalid";
  let params: FieldIssue["params"];
  // Day 6: our own checks (superRefine in @wakeel/shared) name their rule themselves.
  const customRule = issue.code === "custom" ? (issue.params as { rule?: ValidationRule } | undefined)?.rule : undefined;
  if (customRule) rule = customRule;
  else if (issue.code === "invalid_type" && issue.input === undefined) rule = "required";
  else if (issue.code === "too_small") {
    const minimum = Number(issue.minimum);
    // .min(1) on a string = "can't be empty" → show "required", not "at least 1 character".
    rule = minimum <= 1 ? "required" : "too_small";
    params = { minimum };
  } else if (issue.code === "too_big") {
    rule = "too_big";
    params = { maximum: Number(issue.maximum) };
  } else if (issue.code === "invalid_format" && issue.format === "email") rule = "invalid_email";
  return { field, message: issue.message, rule, ...(params && { params }) };
}

// ── Accounts, roles, multi-tenancy (Day 4) ────────────────────

/**
 * Roles inside ONE business:
 *  - owner:    everything, including adding team members and changing roles
 *  - manager:  runs the day-to-day (content, bookings, invoices — later days)
 *  - reviewer: read-only + approves AI actions (Day 18–19)
 */
export const ROLES = ["owner", "manager", "reviewer"] as const;
export const roleSchema = z.enum(ROLES);
export type Role = z.infer<typeof roleSchema>;

const emailSchema = z.string().trim().toLowerCase().email("enter a valid email").max(254);
// bcrypt only uses the first 72 bytes of a password, so we cap it there.
const passwordSchema = z
  .string()
  .min(8, "password must be at least 8 characters")
  .max(72, "password must be at most 72 characters");
const nameSchema = z.string().trim().min(2, "too short").max(80, "too long");

/** Sign up = create a NEW business and its first user (the owner). */
export const registerSchema = z.object({
  businessName: nameSchema,
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "enter your password").max(72),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** Owner adds a team member to THEIR business (real email invites come later). */
export const addMemberSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  role: roleSchema,
  password: passwordSchema,
});
export type AddMemberInput = z.infer<typeof addMemberSchema>;

/** What the API sends about a user. Never includes the password hash. */
export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface PublicBusiness {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null; // Day 6
  createdAt: string;
}

/** GET /api/auth/me, and the reply to register/login. */
export interface MeResponse {
  user: PublicUser;
  business: PublicBusiness;
}
