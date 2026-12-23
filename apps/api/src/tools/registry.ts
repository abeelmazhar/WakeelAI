/**
 * Day 13: the TOOL REGISTRY — every action the agent may take, in one list.
 *
 * Tool calling in one picture:
 *
 *   customer: "Are you open on Friday?"
 *     → model: "call getBusinessHours with { from: "2026-12-18", days: 1 }"   (JSON, not an answer)
 *     → us:    check that input with the tool's zod schema, run the tool
 *     → model: reads the result → "Yes, on Friday we're open 4–10 PM."
 *
 * The model never runs code and never touches the database. It can only ASK,
 * with input we validate, and every tool gets its business from `ToolContext`,
 * which the SERVER fills in (from the widget key or the login). Nothing the
 * customer or the model writes can point a tool at another business.
 *
 * Adding a tool (Day 15: bookings, Day 17: invoices and leads) = write one file with
 * defineTool() and add it to TOOLS. The agent, the stream and the Inbox pick
 * it up without changes.
 */
import type { AITool } from "@wakeel/ai";
import { getBusinessHours } from "./businessHours.js";
import { cancelBooking, checkAvailability, createBooking } from "./bookings.js";
import { createInvoice, saveLead } from "./invoices.js";
import { handOverToHuman } from "./handover.js";
import type { ToolContext, ToolDefinition } from "./types.js";

export type { ToolContext, ToolDefinition } from "./types.js";

export const TOOLS: ToolDefinition[] = [getBusinessHours, checkAvailability, createBooking, cancelBooking, createInvoice, saveLead, handOverToHuman];

/**
 * The tools for ONE answer, with the business already bound in.
 * Day 14: `enabled` = the owner's on/off switches (Agents page). A switched-off
 * tool is not even offered to the model, so it can't be called.
 */
export function toolsFor(ctx: ToolContext, enabled?: Record<string, boolean>): Record<string, AITool> {
  return Object.fromEntries(
    TOOLS.filter((t) => enabled?.[t.name] ?? true).map((t) => [t.name, { description: t.description, input: t.input, run: (input: unknown) => t.run(ctx, input) }]),
  );
}
