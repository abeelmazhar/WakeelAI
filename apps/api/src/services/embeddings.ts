/**
 * Day 8: builds the embedding service once from the validated env.
 * Routes and the indexer import `embeddings` from here; null = search is off.
 */
import { createEmbeddingService } from "@wakeel/ai";
import { env } from "../config/env.js";
import { AppError } from "../lib/errors.js";

const provider = env.EMBEDDING_PROVIDER ?? (env.GEMINI_API_KEY ? "gemini" : "none");
const DEFAULT_MODEL = { gemini: "gemini-embedding-2", ollama: "bge-m3", none: "" } as const;

export const embeddings = createEmbeddingService({
  provider,
  model: env.EMBEDDING_MODEL ?? DEFAULT_MODEL[provider],
  dimensions: env.EMBEDDING_DIMENSIONS,
  gemini: { apiKey: env.GEMINI_API_KEY },
  ollama: { baseUrl: env.OLLAMA_BASE_URL },
});

console.log(`Embeddings: ${embeddings ? `${embeddings.provider} (${embeddings.model}, ${embeddings.dimensions} dims)` : "off"}`);

/** For routes that can't work without search: the service, or a clear 503 the dashboard can show. */
export function requireEmbeddings(): NonNullable<typeof embeddings> {
  if (!embeddings) throw new AppError(503, "embeddings_off", "Search is not configured on this server");
  return embeddings;
}
