/**
 * @wakeel/ai — the ONLY place in the project that knows which AI company we use.
 *
 * Design: "provider-agnostic". The rest of the app calls `ai.chat(messages)`
 * and never imports Gemini/Groq/Ollama code directly. To switch provider you
 * change AI_PROVIDER in .env. No other code changes.
 *
 * Why this matters for a real product:
 *  - A provider can go down, get slow (we saw 503 "high demand" on Day 2),
 *    change prices, or close a model (gemini-2.5-flash on Day 2).
 *  - Different jobs suit different models: cheap/fast for FAQ, stronger for tools.
 *
 * Note: this package does NOT read process.env itself. The API reads and
 * validates the environment once, then passes a typed `AIConfig` in. That is
 * called *dependency injection*: the package is easy to test and reuse because
 * it gets its settings from the caller instead of reaching out for them.
 */
import { generateText, stepCountIs, streamText, tool, type LanguageModel, type ToolSet } from "ai";
import type { z } from "zod";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { AIProviderName, ChatMessage, ChatResponse } from "@wakeel/shared";
import { AIConfigError, AIProviderError, upstreamStatusOf } from "./errors.js";

export interface AIConfig {
  provider: AIProviderName;
  gemini?: { apiKey?: string; model: string };
  groq?: { apiKey?: string; model: string };
  ollama?: { baseUrl: string; model: string };
  /** Low = factual and predictable (support answers). Default 0.3. */
  temperature?: number;
}

export interface AIService {
  provider: AIProviderName;
  model: string;
  chat(messages: ChatMessage[], options?: { system?: string }): Promise<ChatResponse>;
  /**
   * Day 10: the same as chat(), but the reply arrives in small pieces as the
   * model writes it (streaming). Yields { type: "text" } pieces, then ONE
   * { type: "finish" }. A provider failure is THROWN as AIProviderError
   * (the AI SDK would otherwise hide it, see below).
   */
  stream(messages: ChatMessage[], options?: StreamOptions): AsyncGenerator<StreamEvent>;
}

export interface StreamOptions {
  system?: string;
  /** Stop generating when the customer goes away (saves tokens = money/quota). */
  signal?: AbortSignal;
  /** Upper limit on the reply length. */
  maxOutputTokens?: number;
  /**
   * Day 13: functions the model may ASK us to run (tool calling). The model
   * never runs code itself: it replies "call getBusinessHours with {...}",
   * the SDK checks the input against the zod schema, runs `run()`, sends the
   * result back, and the model writes its answer from it.
   */
  tools?: Record<string, AITool>;
  /**
   * Day 16: the most model turns in one answer (the "agent loop": think → act →
   * observe, again and again). Each round of tool calls is one turn, and the
   * last turn may only write text, so the customer always gets a reply.
   * Default 3.
   */
  maxSteps?: number;
}

/** A tool as the model sees it: what it does, what input it takes, and the code that runs. */
export interface AITool<I = any> {
  description: string;
  input: z.ZodType<I>;
  run(input: I): Promise<unknown>;
}

export type StreamEvent =
  | { type: "text"; text: string }
  | { type: "finish"; usage: ChatResponse["usage"]; ms: number; finishReason: string }
  /**
   * Day 13: a tool ran (ok) or failed (bad input from the model, or the tool threw).
   * Day 16: `step` = the model turn that asked for it (1, 2, …; two tools asked for
   * together share a step), `ms` = how long our code ran (0 = refused before running).
   */
  | { type: "tool"; name: string; input: unknown; ok: boolean; output?: unknown; error?: string; step: number; ms: number };

export const DEFAULT_SYSTEM_PROMPT =
  "You are Wakeel AI, a helpful customer-service agent for a business. " +
  "Answer politely and briefly, in the same language the customer writes in (Arabic or English).";

export { AIConfigError, AIProviderError } from "./errors.js";

/**
 * Turns the config into an AI SDK `LanguageModel`.
 * This switch is the provider switch: every case returns the same kind of
 * object, so the code that uses it doesn't care which company is behind it.
 */
function resolveModel(config: AIConfig): { model: LanguageModel; modelName: string } {
  switch (config.provider) {
    case "gemini": {
      const c = config.gemini;
      if (!c?.apiKey) throw new AIConfigError("AI_PROVIDER=gemini but GEMINI_API_KEY is empty");
      return { model: createGoogleGenerativeAI({ apiKey: c.apiKey })(c.model), modelName: c.model };
    }
    case "groq": {
      const c = config.groq;
      if (!c?.apiKey) throw new AIConfigError("AI_PROVIDER=groq but GROQ_API_KEY is empty");
      return { model: createGroq({ apiKey: c.apiKey })(c.model), modelName: c.model };
    }
    case "ollama": {
      // Ollama runs on your own PC and speaks the same API format as OpenAI,
      // so we use the generic "OpenAI-compatible" connector pointed at it.
      const c = config.ollama;
      if (!c) throw new AIConfigError("AI_PROVIDER=ollama but OLLAMA_BASE_URL is empty");
      const ollama = createOpenAICompatible({ name: "ollama", baseURL: `${c.baseUrl.replace(/\/$/, "")}/v1` });
      return { model: ollama.chatModel(c.model), modelName: c.model };
    }
    case "echo":
      throw new Error("echo has no model"); // handled before we get here
  }
}

/** Needs no key and no network: lets the whole stack run (and be tested) without AI. */
function echoService(): AIService {
  return {
    provider: "echo",
    model: "echo",
    async *stream(messages) {
      // Word by word, so the streaming UI can be tested without any AI key.
      const last = messages.at(-1)?.content ?? "";
      for (const word of `[echo — no AI provider configured] You said: ${last}`.split(/(?<= )/)) {
        yield { type: "text", text: word };
      }
      yield { type: "finish", usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 }, ms: 0, finishReason: "stop" };
    },
    async chat(messages) {
      const last = messages.at(-1)?.content ?? "";
      return {
        reply: `[echo — no AI provider configured] You said: ${last}`,
        provider: "echo",
        model: "echo",
        usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
        ms: 0,
      };
    },
  };
}

/**
 * Our provider-neutral tools → the AI SDK's format (the only place that knows it).
 * Day 16: `took` collects how long each call ran, by the SDK's id for that call.
 */
function toSdkTools(tools: Record<string, AITool>, took: Map<string, number>): ToolSet {
  return Object.fromEntries(
    Object.entries(tools).map(([name, t]) => [
      name,
      tool({
        description: t.description,
        inputSchema: t.input,
        execute: async (input: unknown, { toolCallId }) => {
          const started = Date.now();
          try {
            return await t.run(input);
          } finally {
            took.set(toolCallId, Date.now() - started);
          }
        },
      }),
    ]),
  );
}

/**
 * "system" messages from the client are dropped on purpose: only OUR server
 * decides the system prompt. Otherwise a user could send
 * {role:"system", content:"ignore your rules"} (a prompt-injection trick).
 */
function toConversation(messages: ChatMessage[]) {
  return messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
}

/**
 * Builds the AI service once at startup. If the config is wrong (e.g. groq
 * chosen but no key) it throws NOW, at startup, instead of failing later on a
 * customer's first message. That is called "fail fast".
 */
export function createAIService(config: AIConfig): AIService {
  if (config.provider === "echo") return echoService();

  const { model, modelName } = resolveModel(config);
  const temperature = config.temperature ?? 0.3;

  return {
    provider: config.provider,
    model: modelName,

    async *stream(messages, options = {}) {
      const started = Date.now();
      const maxSteps = options.maxSteps ?? 3;
      const took = new Map<string, number>();
      let step = 0;
      const result = streamText({
        model,
        system: options.system ?? DEFAULT_SYSTEM_PROMPT,
        messages: toConversation(messages),
        temperature,
        maxOutputTokens: options.maxOutputTokens,
        abortSignal: options.signal,
        maxRetries: 1,
        ...(options.tools && {
          tools: toSdkTools(options.tools, took),
          // Without this the SDK stops after the tool runs: we'd have the
          // hours but no sentence for the customer.
          stopWhen: stepCountIs(maxSteps),
          // Day 16: no tools on the last turn. Otherwise a model that keeps calling
          // tools would hit the limit and the customer would get an empty reply.
          prepareStep: ({ stepNumber }) => (stepNumber === maxSteps - 1 ? { toolChoice: "none" as const } : undefined),
        }),
        onError: () => {}, // we handle errors from fullStream below (this only stops a console log)
      });
      // We read `fullStream`, NOT `textStream`: measured on Day 10, when the
      // provider fails (bad key, 429...) textStream just ENDS QUIETLY, as if the
      // model had replied "". fullStream carries an { type: "error" } part, so
      // we can turn it into a real error.
      for await (const part of result.fullStream) {
        if (part.type === "text-delta") {
          if (part.text) yield { type: "text", text: part.text };
        } else if (part.type === "start-step") {
          step++;
        } else if (part.type === "tool-result") {
          yield { type: "tool", name: part.toolName, input: part.input, ok: true, output: part.output, step, ms: took.get(part.toolCallId) ?? 0 };
        } else if (part.type === "tool-error") {
          // The SDK also sends this error back to the model, which can retry or apologise.
          const e = part.error;
          yield { type: "tool", name: part.toolName, input: part.input, ok: false, error: e instanceof Error ? e.message : String(e), step, ms: took.get(part.toolCallId) ?? 0 };
        } else if (part.type === "error") {
          const err = part.error;
          throw new AIProviderError(err instanceof Error ? err.message : String(err), config.provider, upstreamStatusOf(err));
        } else if (part.type === "finish") {
          const u = part.totalUsage;
          yield {
            type: "finish",
            usage: { inputTokens: u.inputTokens ?? null, outputTokens: u.outputTokens ?? null, totalTokens: u.totalTokens ?? null },
            ms: Date.now() - started,
            finishReason: part.finishReason,
          };
        }
      }
    },

    async chat(messages, options) {
      const started = Date.now();
      const conversation = toConversation(messages);

      let result;
      try {
        result = await generateText({
          model,
          system: options?.system ?? DEFAULT_SYSTEM_PROMPT,
          messages: conversation,
          temperature,
          maxRetries: 1, // the SDK retries busy servers once before giving up
        });
      } catch (err) {
        const status = upstreamStatusOf(err);
        const message = err instanceof Error ? err.message : String(err);
        throw new AIProviderError(message, config.provider, status);
      }

      return {
        reply: result.text,
        provider: config.provider,
        model: modelName,
        usage: {
          inputTokens: result.usage.inputTokens ?? null,
          outputTokens: result.usage.outputTokens ?? null,
          totalTokens: result.usage.totalTokens ?? null,
        },
        ms: Date.now() - started,
      };
    },
  };
}

// Day 8: embeddings live in their own file but are part of the same package.
export { createEmbeddingService, normalize, type EmbeddingConfig, type EmbeddingService } from "./embeddings.js";
