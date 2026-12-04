/**
 * Builds the AI service once from the validated env.
 * Routes import `ai` from here; they never know which provider is behind it.
 */
import { createAIService } from "@wakeel/ai";
import { env } from "../config/env.js";

export const ai = createAIService({
  provider: env.AI_PROVIDER,
  temperature: env.AI_TEMPERATURE,
  gemini: { apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL },
  groq: { apiKey: env.GROQ_API_KEY, model: env.GROQ_MODEL },
  ollama: { baseUrl: env.OLLAMA_BASE_URL, model: env.OLLAMA_MODEL },
});

console.log(`AI provider: ${ai.provider} (${ai.model})`);
