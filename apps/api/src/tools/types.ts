/** Day 13: what a tool is (its own file so tools and the registry can both import it). */
import type { ObjectId } from "mongodb";
import type { BookingChannel } from "@wakeel/shared";
import type { z } from "zod";

/** Filled in by the server for each answer: never by the model. */
export interface ToolContext {
  businessId: ObjectId;
  /** "Now", passed in so tests can pretend it's any day. */
  now: Date;
  /** Day 15: where the chat happens (a booking from the test chat is marked as such). */
  channel: BookingChannel;
  /** Day 15: the website chat ("cv_…"), when the widget sent one. */
  conversationPublicId?: string;
  /**
   * Day 16: everything the CUSTOMER wrote in this chat (never the agent's own
   * words), so a tool can check that a name or number wasn't made up by the
   * model. null = not called from a chat (tests).
   */
  customerText: string | null;
}

export interface ToolDefinition<I = any> {
  /** The name the model calls. camelCase verb + noun: models pick tools by name and description. */
  name: string;
  /** Tells the model WHEN to use the tool. This is a prompt: write it carefully. */
  description: string;
  /** The input the model must send. Checked before `run`; bad input never reaches our code. */
  input: z.ZodType<I>;
  run(ctx: ToolContext, input: I): Promise<unknown>;
}

/** Keeps the types of `input` and `run` together (no `any` leaks out). */
export const defineTool = <I>(t: ToolDefinition<I>): ToolDefinition<I> => t;
