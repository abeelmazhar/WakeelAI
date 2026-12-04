// Types, validation schemas and constants shared by the web app, mobile app,
// widget, API and AI package.
//
// WHY a zod schema instead of only a TypeScript type?
//   A TypeScript type disappears when the code runs: it can't stop bad data
//   that arrives over the network. A zod schema is a real object that checks
//   data at runtime AND gives us the TypeScript type (z.infer), so the rule is
//   written once and both the frontend and the backend use the same one.
import { z } from "zod";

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
