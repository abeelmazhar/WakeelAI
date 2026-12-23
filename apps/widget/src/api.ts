/**
 * The widget's two calls to the public API (no login, the business is the key).
 *
 *   loadConfig(): GET  /api/widget/:key        branding
 *   ask():        POST /api/widget/:key/chat   the answer, streamed (SSE)
 *   updates():    GET  /api/widget/:key/conversations/:cvId?after=…   Day 18: the team's replies
 *
 * These are CROSS-ORIGIN requests: the page is on clinic.sa, the API on our
 * domain. The browser first asks the API "may clinic.sa call you?" (a CORS
 * preflight, because we send JSON) and only then sends the real request.
 */
// Only TYPES from the main package (they vanish at build time), and the reader
// from its own zod-free file: keeps the widget small.
import type { AgentEvent, AgentMessage, ApiErrorBody, WidgetConfig, WidgetConversationUpdate } from "@wakeel/shared";
import { readAgentEvents } from "@wakeel/shared/stream";

export class WidgetError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

async function failure(res: Response): Promise<WidgetError> {
  const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
  return new WidgetError(body?.error.code ?? "unknown_error", body?.error.message ?? `HTTP ${res.status}`);
}

export function createClient(apiUrl: string, key: string) {
  const base = `${apiUrl}/api/widget/${encodeURIComponent(key)}`;

  async function loadConfig(): Promise<WidgetConfig> {
    const res = await fetch(base);
    if (!res.ok) throw await failure(res);
    return res.json() as Promise<WidgetConfig>;
  }

  /**
   * Sends the conversation; onEvent gets sources → text pieces → done (or an error event).
   * conversationId (Day 12): this chat's "cv_…" id, so the business sees it in its Inbox.
   */
  async function ask(messages: AgentMessage[], conversationId: string, onEvent: (e: AgentEvent) => void, signal?: AbortSignal): Promise<void> {
    let res: Response;
    try {
      res = await fetch(`${base}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages, conversationId }),
        signal,
      });
    } catch (err) {
      if (signal?.aborted) throw err;
      throw new WidgetError("network_error", "Can't reach the server");
    }
    // Before the stream starts, errors are normal JSON (403, 503 ai_busy…).
    if (!res.ok || !res.headers.get("content-type")?.startsWith("text/event-stream")) throw await failure(res);
    await readAgentEvents(res.body!, onEvent);
  }

  /** Day 18: who has the chat, and the team's replies after `after` (ISO time). */
  async function updates(conversationId: string, after: string): Promise<WidgetConversationUpdate> {
    const res = await fetch(`${base}/conversations/${encodeURIComponent(conversationId)}?after=${encodeURIComponent(after)}`);
    if (!res.ok) throw await failure(res);
    return res.json() as Promise<WidgetConversationUpdate>;
  }

  /** Day 17: invoice links on this address become clickable in replies. */
  const origin = new URL(apiUrl).origin;
  return { loadConfig, ask, updates, origin };
}

export type Client = ReturnType<typeof createClient>;
