/** The two error types of @wakeel/ai (in their own file so chat and embeddings can share them). */
import type { AIProviderName } from "@wakeel/shared";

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
