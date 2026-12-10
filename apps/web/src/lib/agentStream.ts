/**
 * Day 10: talk to the support agent and receive its reply AS IT IS WRITTEN.
 *
 * The API answers with Server-Sent Events (text/event-stream):
 *
 *   event: sources        ← the numbered chunks, first
 *   data: {...}
 *
 *   event: delta          ← a piece of text (many)
 *   data: {"text":"..."}
 *
 *   event: done           ← answered? citations? tokens, time
 *
 * The browser has `EventSource` for SSE, but it can only do GET requests
 * without a body. We need POST (the conversation goes in the body), so we use
 * fetch() and read `res.body` piece by piece with a reader instead.
 *
 * Reading the stream itself (buffering pieces that end mid-event or
 * mid-letter) is readAgentEvents in @wakeel/shared, shared with the widget.
 */
import { readAgentEvents, type AgentEvent, type AgentMessage, type ApiErrorBody } from "@wakeel/shared";
import { ApiError } from "./api";

export async function streamAgent(
  messages: AgentMessage[],
  onEvent: (e: AgentEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch("/api/agent/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages }),
      credentials: "same-origin",
      cache: "no-store",
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ApiError(0, "network_error", "Can't reach the server. Is the API running?");
  }

  // Errors BEFORE the stream started are normal JSON errors (401, 400, 503...).
  if (!res.ok || !res.headers.get("content-type")?.startsWith("text/event-stream")) {
    const err = ((await res.json().catch(() => null)) as ApiErrorBody | null)?.error;
    throw new ApiError(res.status, err?.code ?? "unknown_error", err?.message ?? `Request failed (${res.status})`, err?.details as ApiError["details"]);
  }

  await readAgentEvents(res.body!, onEvent);
}
