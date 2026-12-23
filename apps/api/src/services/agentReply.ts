/**
 * Day 10–11: stream the support agent's answer as Server-Sent Events.
 *
 * Used by BOTH doors to the agent:
 *   - POST /api/agent/chat          the dashboard's "Test the agent" (logged in)
 *   - POST /api/widget/:key/chat    the website widget (public, by widget key)
 * The routes only decide WHICH business; everything below is the same.
 *
 * Why Server-Sent Events (SSE)?
 *   A normal JSON reply arrives only when the model has finished (3–6 s for a
 *   paragraph). With SSE the server keeps the response open and writes small
 *   pieces as the model produces them:
 *
 *     event: delta
 *     data: {"text":"Dental implant with crown costs "}
 *
 *   (each event ends with an empty line). SSE is plain HTTP, one direction
 *   (server → browser), which is all a chat reply needs. WebSockets are
 *   two-way and need their own server: overkill here, and they don't fit
 *   serverless functions.
 *
 * Errors: BEFORE the first byte we can still answer with a normal HTTP error
 * (401, 400, 503 "AI busy"...). That's why we wait for the model's FIRST piece
 * of text before sending the 200 headers. After that the status is already
 * sent, so a failure becomes an `error` event inside the stream.
 *
 * Day 12: `onReply` (optional) gets what the agent did (text, answered,
 * cited sources, error), so the widget route can save it for the Inbox.
 * It runs BEFORE res.end(): on Vercel a function may be frozen as soon as the
 * response ends, so work after that is not guaranteed to run. The visitor
 * already has the whole answer by then (the `done` event), so they don't wait.
 *
 * Day 13: the model may call TOOLS (tools/registry.ts) before it writes. Each
 * tool that runs becomes a `tool` event (name + ok only: the data stays here)
 * and is listed in `done.tools` and in the saved reply, so the owner can see
 * in the Inbox that the hours came from the settings, not from a document.
 *
 * Day 14: the business's AGENT SETTINGS (Agents page) are read here for every
 * answer: the tools switched on, and the name, tone, language and
 * instructions that planAnswer() turns into the system prompt.
 *
 * Day 15: the BOOKING tools. They are offered only when the owner switched
 * them on AND the business has at least one active service (nothing to book
 * otherwise). The services list goes into the prompt, so the model knows
 * what can be booked and each service's id for the tools. `meta` says where
 * the chat happens (website or test chat), so a booking records its channel.
 *
 * Day 16: the AGENT LOOP. The model may take several turns (check → book →
 * answer), up to AGENT_MAX_STEPS. Every tool call is saved in the Action Log
 * as it happens; the saves run beside the stream and are awaited before
 * res.end(), for the same reason as onReply (Day 12).
 *
 * Day 17: createInvoice is offered only when the business has a VAT number
 * (Settings): a tax invoice without one is not valid. saveLead needs nothing.
 *
 * Day 18: HANDOVER. `done.handedOver` tells the widget the team has the chat
 * now: the agent called handOverToHuman, or this was its SECOND "I don't
 * know" in a row (`meta.previousMiss`), which the server hands over itself
 * and says so to the customer. (A chat that is already with the team never
 * gets here: the widget route answers it without the AI.)
 */
import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { BOOKING_TOOLS, parseCitations, type AgentDone, type BookingChannel, type AgentEvent, type AgentMessage, type TokenUsage } from "@wakeel/shared";
import { AIProviderError, type StreamEvent } from "@wakeel/ai";
import { AGENT_MAX_OUTPUT_TOKENS, AGENT_MAX_STEPS, isNoAnswer, planAnswer } from "./agent.js";
import { ai } from "./ai.js";
import type { AgentReply } from "./conversations.js";
import { requireEmbeddings } from "./embeddings.js";
import { logToolCall, type RunRef } from "./actionLog.js";
import { toolsFor } from "../tools/registry.js";
import { loadAgentSettings } from "./agentSettings.js";
import { activeServices } from "./bookings.js";
import { hasVatNumber } from "./invoices.js";
import { handoverNotice, requestHuman } from "./handover.js";

export interface ChatMeta {
  channel: BookingChannel;
  /** The website chat ("cv_…"), when there is one. */
  conversationPublicId?: string;
  /** Day 18: the agent's previous answer in this chat was "I don't know" (a second one hands over). */
  previousMiss?: boolean;
  /** Day 18: the business phone, for the "a team member will reply" notice. */
  businessPhone?: string;
}

/** Writes one SSE event. */
function send(res: Response, e: AgentEvent) {
  res.write(`event: ${e.event}\ndata: ${JSON.stringify(e.data)}\n\n`);
}

function openStream(res: Response) {
  res.status(200).set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform", // no-transform: proxies must not compress/buffer it
    Connection: "keep-alive",
    "X-Accel-Buffering": "no", // tells nginx-style proxies not to hold the pieces back
  });
  res.flushHeaders();
}

const ZERO: TokenUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

export async function streamAgentAnswer(
  req: Request,
  res: Response,
  businessId: ObjectId,
  messages: AgentMessage[],
  meta: ChatMeta,
  onReply?: (reply: AgentReply) => Promise<void>,
): Promise<void> {
  requireEmbeddings();
  const started = Date.now();

  // Day 14: how the owner set up this business's agent (defaults if never saved).
  const agent = await loadAgentSettings(businessId);
  // The tools for THIS business only: the business is bound in here, by the server,
  // and only the tools the owner switched on.
  const now = new Date();
  // Day 15: booking tools only when there is something to book.
  const bookingOn = BOOKING_TOOLS.some((t) => agent.tools[t]);
  const services = bookingOn ? await activeServices(businessId) : [];
  const enabled = { ...agent.tools, ...(services.length ? {} : Object.fromEntries(BOOKING_TOOLS.map((t) => [t, false]))) };
  if (enabled.createInvoice && !(await hasVatNumber(businessId))) enabled.createInvoice = false;
  // Day 16: only the customer's own words count as "the customer gave their number".
  const customerText = messages.filter((m) => m.role === "user").map((m) => m.content).join("\n");
  const tools = toolsFor({ businessId, now, ...meta, customerText }, enabled);

  // 1–2. RETRIEVE + AUGMENT (a failure here is a normal JSON error).
  const plan = await planAnswer(businessId, messages, { tools: Object.keys(tools), now, agent, services });

  const done = (d: Partial<AgentDone> & Pick<AgentDone, "answered" | "noAnswer" | "citations">): AgentDone => ({
    tools: [],
    provider: ai.provider,
    model: ai.model,
    usage: ZERO,
    firstTokenMs: null,
    ms: Date.now() - started,
    ...d,
  });

  /**
   * Day 18: a second miss in a row → the team takes it. Returns the sentence
   * to add to the answer, or null. Only in a saved website chat, and only if
   * the owner left the handover tool switched on.
   */
  const stuck = async (answered: boolean): Promise<string | null> => {
    if (answered || !meta.previousMiss || !meta.conversationPublicId || !enabled.handOverToHuman) return null;
    const moved = await requestHuman({ businessId, publicId: meta.conversationPublicId }, "stuck", null, now);
    return moved ? handoverNotice(plan.language, meta.businessPhone) : null;
  };

  // Nothing close enough → "I don't know" WITHOUT calling the model.
  if (!plan.system) {
    openStream(res);
    send(res, { event: "sources", data: { sources: [], language: plan.language } });
    send(res, { event: "delta", data: { text: plan.noAnswerText } });
    const notice = await stuck(false);
    if (notice) send(res, { event: "delta", data: { text: `\n\n${notice}` } });
    send(res, { event: "done", data: done({ answered: false, noAnswer: "no_sources", citations: [], firstTokenMs: Date.now() - started, handedOver: !!notice }) });
    await onReply?.({ text: notice ? `${plan.noAnswerText}\n\n${notice}` : plan.noAnswerText, answered: false, sources: [] });
    res.end();
    return;
  }

  // If the customer closes the chat, stop the model: tokens cost quota/money.
  const abort = new AbortController();
  res.on("close", () => {
    if (!res.writableFinished) abort.abort();
  });

  // 3. GENERATE, streamed.
  const stream = ai.stream(plan.messages, { system: plan.system, signal: abort.signal, maxOutputTokens: AGENT_MAX_OUTPUT_TOKENS, maxSteps: AGENT_MAX_STEPS, tools });

  // Wait for the first event BEFORE sending headers: if the provider is busy
  // (429) this throws, and errorHandler answers a clean 503 "ai_busy".
  let next = await stream.next();

  openStream(res);
  send(res, { event: "sources", data: { sources: plan.sources, language: plan.language } });

  let reply = "";
  const used: string[] = [];
  // Day 16: one id for this answer, shared by all its log entries.
  const runRef: RunRef = { businessId, runId: new ObjectId(), ...meta };
  const logs: Promise<void>[] = [];
  let firstTokenMs: number | null = null;
  let finish: Extract<StreamEvent, { type: "finish" }> | null = null;
  try {
    while (!next.done) {
      const e = next.value;
      if (e.type === "text") {
        firstTokenMs ??= Date.now() - started;
        reply += e.text;
        send(res, { event: "delta", data: { text: e.text } });
      } else if (e.type === "tool") {
        used.push(e.name);
        logs.push(logToolCall(runRef, e)); // not awaited here: the answer must not wait for it
        send(res, { event: "tool", data: { name: e.name, ok: e.ok } });
        if (!e.ok) console.warn(`[${req.id}] tool ${e.name} failed:`, e.error);
      } else {
        finish = e;
      }
      next = await stream.next();
    }
  } catch (err) {
    await Promise.all(logs);
    if (abort.signal.aborted) {
      // The customer left: nobody to tell, but keep what they saw.
      await onReply?.({ text: reply, answered: !isNoAnswer(reply), sources: [], error: reply ? undefined : "stopped", tools: used });
      return;
    }
    const busy = err instanceof AIProviderError && (err.upstreamStatus === 429 || err.upstreamStatus === 503);
    console.error(`[${req.id}] agent stream failed:`, err instanceof Error ? err.message : err);
    const code = busy ? "ai_busy" : "ai_provider_error";
    send(res, {
      event: "error",
      data: { code, message: busy ? "The AI service is busy. Please try again in a moment." : "The AI service failed to answer." },
    });
    await onReply?.({ text: reply, answered: false, sources: [], error: code, tools: used });
    res.end();
    return;
  }

  // Did it answer? Yes, unless it replied with our "I don't know" sentence.
  const answered = !isNoAnswer(reply);
  const citations = answered ? parseCitations(reply, plan.sources.length) : [];
  const notice = await stuck(answered);
  if (notice) {
    send(res, { event: "delta", data: { text: `\n\n${notice}` } });
    reply += `\n\n${notice}`;
  }
  send(res, {
    event: "done",
    data: done({ answered, noAnswer: answered ? null : "not_in_sources", citations, usage: finish?.usage ?? ZERO, firstTokenMs, tools: used, handedOver: !!notice || used.includes("handOverToHuman"), approvalRequested: used.includes("cancelBooking") }),
  });
  await Promise.all(logs);
  await onReply?.({ text: reply, answered, sources: citations.map((n) => plan.sources[n - 1]).filter(Boolean), tools: used });
  res.end();
}
