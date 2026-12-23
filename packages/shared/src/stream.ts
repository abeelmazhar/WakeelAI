/**
 * Day 11: reading the agent's streamed answer in a BROWSER.
 *
 * This file imports no libraries (only types), on purpose: the website widget
 * imports "@wakeel/shared/stream" instead of the whole package, so zod and
 * the schemas stay out of its bundle (the widget must load fast on any site).
 */
import type { AgentEvent } from "./agent.js";

/** Day 18: how often the widget asks for the team's replies while a person handles the chat (here: no zod, the widget imports it). */
export const WIDGET_POLL_MS = 4000;

/**
 * Reads a Server-Sent Events body ("event: x\ndata: {...}\n\n" …) and calls
 * onEvent for every complete event. Used by the dashboard's agent test page
 * AND the website widget, so the tricky part is written once:
 *
 * A piece from the network can end in the MIDDLE of an event (or of an Arabic
 * letter: UTF-8 uses 2 bytes for it). So we keep a buffer, decode with
 * { stream: true }, and only handle events that have ended (empty line).
 */
export async function readAgentEvents(body: ReadableStream<Uint8Array>, onEvent: (e: AgentEvent) => void): Promise<void> {
  const reader = body.getReader();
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
