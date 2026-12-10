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
 * A piece from the network can end in the MIDDLE of an event (or even in the
 * middle of an Arabic letter: UTF-8 uses 2 bytes for it). So we keep a buffer,
 * decode with { stream: true }, and only handle events that are complete
 * (they end with an empty line).
 */
import type { AgentEvent, AgentMessage, ApiErrorBody } from "@wakeel/shared";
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

  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let end: number;
    while ((end = buffer.indexOf("\n\n")) >= 0) {
      const raw = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const event = /^event: (.+)$/m.exec(raw)?.[1];
      const data = /^data: (.*)$/m.exec(raw)?.[1];
      if (event && data) onEvent({ event, data: JSON.parse(data) } as AgentEvent);
    }
  }
}
