/**
 * Day 11: the website chat widget.
 *
 * A business pastes ONE tag into its website:
 *   <script src="https://<dashboard>/widget.js" data-key="wk_…" defer></script>
 *
 * The key is PUBLIC (anyone can read it in the page's HTML). It only says
 * "which business's agent to talk to"; it never gives access to the
 * dashboard. To stop other websites from using it, the owner can list the
 * websites allowed to show the chat (`allowedOrigins`).
 */
import { z } from "zod";
import type { Language } from "./business.js";
import type { AgentAvatar } from "./agentSettings.js";

export const DEFAULT_WIDGET_COLOR = "#069073";
export const MAX_ALLOWED_ORIGINS = 10;

/** A widget key looks like "wk_" + 22 URL-safe characters. */
export const WIDGET_KEY_PATTERN = /^wk_[A-Za-z0-9_-]{16,64}$/;

/**
 * "clinic.sa", "https://www.clinic.sa/" or "http://localhost:8080" → the
 * ORIGIN ("https://clinic.sa"): scheme + host + port, which is exactly what a
 * browser sends in the Origin header. Paths are not allowed: the browser never
 * sends them, so they could never match.
 */
export function toOrigin(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.pathname !== "/" || url.search || url.hash || url.username) return null;
    return url.origin;
  } catch {
    return null;
  }
}

const originSchema = z.string().transform((s, ctx) => {
  const origin = toOrigin(s);
  if (!origin) {
    ctx.addIssue({ code: "custom", message: "enter a website like https://clinic.sa", params: { rule: "invalid_origin" } });
    return z.NEVER;
  }
  return origin;
});

const greetingSchema = z.string().trim().max(200, "too long");

/** What the owner edits on the dashboard's Widget page (PUT /api/business/widget). */
export const widgetSettingsSchema = z.object({
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "pick a colour").transform((c) => c.toLowerCase()),
  greeting: z.object({ en: greetingSchema, ar: greetingSchema }),
  allowedOrigins: z
    .array(originSchema)
    .max(MAX_ALLOWED_ORIGINS, `at most ${MAX_ALLOWED_ORIGINS} websites`)
    .transform((list) => [...new Set(list)]), // the same site twice → once
});
export type WidgetSettingsInput = z.input<typeof widgetSettingsSchema>;

export interface WidgetSettings {
  key: string;
  color: string;
  greeting: { en: string; ar: string };
  allowedOrigins: string[];
}
export interface WidgetSettingsResponse {
  widget: WidgetSettings;
}

/** What the widget loads on a business's website (GET /api/widget/:key). Public: nothing private in it. */
export interface WidgetConfig {
  name: string; // the business
  logoUrl: string | null;
  /** Day 14: the agent's name and avatar (Agents page), shown in the widget header. */
  agent: { name: string; avatar: AgentAvatar };
  color: string;
  greeting: { en: string; ar: string };
  defaultLanguage: Language;
  /** false = search isn't set up on the server: the widget says the assistant is unavailable. */
  available: boolean;
}

// The SSE reader (readAgentEvents) is in ./stream.ts: it has no zod, so the widget can import it alone.
export { readAgentEvents } from "./stream.js";
