/**
 * Day 16: saving every tool call the agent makes (the Action Log).
 *
 * Called by streamAgentAnswer() for each `tool` event. Phone numbers are
 * masked BEFORE saving: a log is read by more people and kept longer than a
 * booking, so it should hold less personal data.
 */
import { ObjectId } from "mongodb";
import { maskPhones, type BookingChannel } from "@wakeel/shared";
import type { StreamEvent } from "@wakeel/ai";
import { collections } from "../db/collections.js";

/** Which answer the call belongs to (filled in by the server, never by the model). */
export interface RunRef {
  businessId: ObjectId;
  runId: ObjectId;
  channel: BookingChannel;
  conversationPublicId?: string;
}

const MAX_ERROR = 500;

/** The SDK's "invalid input" error repeats the whole raw input ("Value: {…}"): keep only what was wrong with it. */
const cleanError = (e: string) => String(maskPhones(e.replace(/Value: [\s\S]*?\nError message: /, ""))).slice(0, MAX_ERROR);

/** Never throws: a failed log must not break the customer's answer. */
export async function logToolCall(run: RunRef, e: Extract<StreamEvent, { type: "tool" }>): Promise<void> {
  try {
    const { actionLogs } = await collections();
    await actionLogs.insertOne({
      _id: new ObjectId(),
      businessId: run.businessId,
      runId: run.runId,
      step: e.step,
      tool: e.name,
      input: maskPhones(e.input) ?? null,
      ok: e.ok,
      output: e.ok ? (maskPhones(e.output) ?? null) : null,
      ...(!e.ok && { error: cleanError(e.error ?? "failed") }),
      ms: e.ms,
      channel: run.channel,
      ...(run.conversationPublicId && { conversationPublicId: run.conversationPublicId }),
      createdAt: new Date(),
    });
  } catch (err) {
    console.error(`could not log the ${e.name} call:`, err instanceof Error ? err.message : err);
  }
}
