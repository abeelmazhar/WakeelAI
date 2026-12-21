/**
 * Day 16: the ACTION LOG. Every tool call the agent makes is saved: which tool,
 * with what input, what came back, how long it took. The chat shows what the
 * agent SAID; the log shows what it DID.
 *
 * One answer can take several steps (the agent loop: think → act → observe),
 * so the entries of one answer share a `runId` and are numbered by `step`:
 *
 *   run 7f3a…  step 1  checkAvailability  ok  120 ms
 *   run 7f3a…  step 2  createBooking      ok  340 ms
 */
import { z } from "zod";
import type { BookingChannel } from "./booking.js";

export interface ActionLogEntry {
  id: string;
  /** The answer this call belongs to: the same for every call of one answer. */
  runId: string;
  /** The model turn that asked for it (1, 2, …). Two tools asked for together share a step. */
  step: number;
  tool: string;
  /** What the model sent. Phone numbers are masked before saving. */
  input: unknown;
  /** false = the input was refused or the tool threw. A polite "no" (booked: false) is ok: true. */
  ok: boolean;
  /** What the tool returned (null when it failed), masked too. */
  output: unknown;
  error: string | null;
  /** How long our code ran (0 = refused before running). */
  ms: number;
  channel: BookingChannel;
  createdAt: string; // ISO time
}

/** GET /api/actions?cursor=…&limit=… (query string, so numbers arrive as text). */
export const actionLogQuerySchema = z.object({
  cursor: z.string().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export interface ActionLogResponse {
  actions: ActionLogEntry[];
  /** Pass it back as ?cursor= for the next (older) page; null = no more. */
  nextCursor: string | null;
}

/** A Saudi mobile in any spelling: 0551234567, +966 55 123 4567, ٠٥٥١٢٣٤٥٦٧. */
const SAUDI_MOBILE = /(?<![\w٠-٩])(?:(?:\+|00)?(?:966|٩٦٦)[\s-]?|[0٠])?[5٥](?:[\s-]?[\d٠-٩]){8}(?![\w٠-٩])/g;
/** Any other long run of digits (a foreign number, an ID). Dates and times have separators, so they stay. */
const LONG_NUMBER = /(?<![\w٠-٩])\+?[\d٠-٩]{9,15}(?![\w٠-٩])/g;

const hide = (s: string) => `•••${s.slice(-4)}`;

/**
 * Hides phone numbers in anything we log, keeping the last 4 digits so the team
 * can still match an entry to a booking. Works on nested objects and on text.
 * A field NAMED like a phone is always masked, even if its value is malformed.
 */
export function maskPhones(value: unknown, key = ""): unknown {
  if (typeof value === "string" || typeof value === "number") {
    const s = String(value);
    if (/phone|mobile/i.test(key)) return s.length > 4 ? hide(s) : "•••";
    const masked = s.replace(SAUDI_MOBILE, hide).replace(LONG_NUMBER, hide);
    return masked === s ? value : masked;
  }
  if (Array.isArray(value)) return value.map((v) => maskPhones(v, key));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, maskPhones(v, k)]));
  return value;
}
