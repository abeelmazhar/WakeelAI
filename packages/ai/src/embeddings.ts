/**
 * Day 8: embeddings. Text in, a list of numbers (a vector) out.
 *
 * An embedding model reads a text and returns e.g. 768 numbers that describe
 * its MEANING. Texts with similar meaning get vectors that point in a similar
 * direction, even in different words or languages:
 *   "How much is an implant?"  ≈  "زراعة سن مع التاج: 5500 ريال"
 * That is what lets the agent find the right paragraph without exact keywords.
 *
 * Same design as chat (index.ts): the app calls `embedDocuments` / `embedQuery`
 * and never knows which company is behind it. EMBEDDING_PROVIDER switches it.
 *
 * Two kinds of calls, because good embedding models treat them differently:
 *  - embedDocuments: the knowledge (chunks of PDFs, FAQs), stored once
 *  - embedQuery:     the customer's question, embedded on every search (Day 9)
 */
import { embed, embedMany, type EmbeddingModel } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { EmbeddingProviderName } from "@wakeel/shared";
import { AIConfigError, AIProviderError } from "./errors.js";

export interface EmbeddingConfig {
  provider: EmbeddingProviderName;
  model: string;
  /** Length of every vector. Must match the Atlas vector index (numDimensions). */
  dimensions: number;
  gemini?: { apiKey?: string };
  ollama?: { baseUrl: string };
}

export interface EmbeddingService {
  provider: Exclude<EmbeddingProviderName, "none">;
  model: string;
  dimensions: number;
  embedDocuments(texts: string[]): Promise<number[][]>;
  embedQuery(text: string): Promise<number[]>;
}

/**
 * Scale a vector to length 1. Then "cosine similarity" is just a dot product,
 * and vectors from models that don't normalise (gemini-embedding-001 at 768
 * dimensions, some Ollama models) compare fairly with each other.
 */
export function normalize(v: number[]): number[] {
  const length = Math.hypot(...v);
  return length > 0 ? v.map((x) => x / length) : v;
}

/** Returns null when embeddings are switched off (provider "none"). */
export function createEmbeddingService(config: EmbeddingConfig): EmbeddingService | null {
  if (config.provider === "none") return null;

  let model: EmbeddingModel;
  // Provider-specific settings: Gemini can shorten its vectors (Matryoshka
  // embeddings: the first 768 numbers are a good summary of all 3072) and
  // wants to know if a text is a document or a question.
  let options: (task: "doc" | "query") => Record<string, Record<string, string | number>> = () => ({});

  if (config.provider === "gemini") {
    if (!config.gemini?.apiKey) throw new AIConfigError("EMBEDDING_PROVIDER=gemini but GEMINI_API_KEY is empty");
    model = createGoogleGenerativeAI({ apiKey: config.gemini.apiKey }).embedding(config.model);
    options = (task) => ({
      google: { taskType: task === "doc" ? "RETRIEVAL_DOCUMENT" : "RETRIEVAL_QUERY", outputDimensionality: config.dimensions },
    });
  } else {
    // Ollama on your own PC (e.g. bge-m3, 1024 dimensions), via its OpenAI-style /v1/embeddings.
    if (!config.ollama) throw new AIConfigError("EMBEDDING_PROVIDER=ollama but OLLAMA_BASE_URL is empty");
    model = createOpenAICompatible({ name: "ollama", baseURL: `${config.ollama.baseUrl.replace(/\/$/, "")}/v1` }).embeddingModel(config.model);
  }

  const provider = config.provider;
  /** Every vector must have the size the database index expects; a mismatch would break search silently. */
  function check(v: number[]): number[] {
    if (v.length !== config.dimensions) {
      throw new AIConfigError(
        `${config.model} returned ${v.length} numbers but EMBEDDING_DIMENSIONS=${config.dimensions}. ` +
          `Set EMBEDDING_DIMENSIONS=${v.length} and recreate the vector index (npm run db:vector-index).`,
      );
    }
    return normalize(v);
  }
  function wrap(err: unknown): never {
    if (err instanceof AIConfigError) throw err;
    const status = (err as { statusCode?: number }).statusCode;
    throw new AIProviderError(err instanceof Error ? err.message : String(err), provider === "gemini" ? "gemini" : "ollama", status);
  }

  return {
    provider,
    model: config.model,
    dimensions: config.dimensions,
    async embedDocuments(texts) {
      if (texts.length === 0) return [];
      try {
        // embedMany sends up to 100 texts per request (Gemini's batch limit) and
        // splits bigger lists for us. 2 requests at a time keeps us inside the
        // free tier's per-minute limit.
        const { embeddings } = await embedMany({ model, values: texts, providerOptions: options("doc"), maxParallelCalls: 2, maxRetries: 2 });
        return embeddings.map(check);
      } catch (err) {
        wrap(err);
      }
    },
    async embedQuery(text) {
      try {
        const { embedding } = await embed({ model, value: text, providerOptions: options("query"), maxRetries: 1 });
        return check(embedding);
      } catch (err) {
        wrap(err);
      }
    },
  };
}
