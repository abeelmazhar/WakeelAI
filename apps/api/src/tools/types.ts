/** Day 13: what a tool is (its own file so tools and the registry can both import it). */
import type { ObjectId } from "mongodb";
import type { z } from "zod";

/** Filled in by the server for each answer: never by the model. */
export interface ToolContext {
  businessId: ObjectId;
  /** "Now", passed in so tests can pretend it's any day. */
  now: Date;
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
