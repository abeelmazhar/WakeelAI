import type { ChatMessage } from "@wakeel/shared";

export interface AIProvider {
  name: string;
  chat(messages: ChatMessage[]): Promise<string>;
}

const SYSTEM_PROMPT =
  "You are Wakeel AI, a helpful legal information assistant. " +
  "Give clear, general legal information and remind users to consult a licensed lawyer for advice on their specific case.";

/**
 * Google Gemini via its REST API. The free tier needs only an API key from
 * https://aistudio.google.com/apikey — no card required.
 */
function geminiProvider(apiKey: string, model: string): AIProvider {
  return {
    name: `gemini:${model}`,
    async chat(messages) {
      const contents = messages
        .filter((m) => m.role !== "system")
        .map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        }));

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents,
          }),
        },
      );
      if (!res.ok) {
        throw new Error(`Gemini request failed: ${res.status} ${await res.text()}`);
      }
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    },
  };
}

/** Used when no API key is configured, so the stack runs end to end without one. */
const echoProvider: AIProvider = {
  name: "echo",
  async chat(messages) {
    const last = messages.at(-1)?.content ?? "";
    return `[AI not configured — set GEMINI_API_KEY] You said: ${last}`;
  },
};

export function createAIProvider(env: Record<string, string | undefined> = process.env): AIProvider {
  if (env.GEMINI_API_KEY) {
    return geminiProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL ?? "gemini-2.5-flash");
  }
  return echoProvider;
}
