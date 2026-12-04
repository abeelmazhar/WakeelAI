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
import { generateText, type LanguageModel } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { AIProviderName, ChatMessage, ChatResponse } from "@wakeel/shared";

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
}

export const DEFAULT_SYSTEM_PROMPT =
  "You are Wakeel AI, a helpful customer-service agent for a business. " +
  "Answer politely and briefly, in the same language the customer writes in (Arabic or English).";

/** Thrown when the config asks for a provider but its key/model is missing. */
export class AIConfigError extends Error {}

/**
 * Thrown when the AI company's server fails (busy, bad key, model closed...).
 * We wrap their many error types into ONE of ours, so the API only has to
 * understand this one class. `upstreamStatus` is the provider's HTTP status.
 */
export class AIProviderError extends Error {
  constructor(
    message: string,
    public readonly provider: AIProviderName,
    public readonly upstreamStatus?: number,
  ) {
    super(message);
  }
}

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
    async chat(messages, options) {
      const started = Date.now();
      // "system" messages from the client are dropped on purpose: only OUR
      // server decides the system prompt. Otherwise a user could send
      // {role:"system", content:"ignore your rules"} (a prompt-injection trick).
      const conversation = messages
        .filter((m) => m.role !== "system")
        .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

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
        const status = (err as { statusCode?: number }).statusCode;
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
