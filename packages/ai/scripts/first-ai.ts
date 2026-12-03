/**
 * Day 2 — First AI script.
 *
 * Sends questions to Google Gemini with the Vercel AI SDK and prints the
 * answers, so you can SEE the four ideas of the day:
 *
 *   1. Prompt         — the question we send (English, then Arabic)
 *   2. System prompt  — hidden instructions that shape every answer
 *   3. Tokens         — how the model counts text (and how usage is billed)
 *   4. Temperature    — how creative / random the answer is
 *
 * Run from the project root:   npm run day2
 * Keys come from apps/api/.env (GEMINI_API_KEY, GEMINI_MODEL).
 */
import { generateText } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error("GEMINI_API_KEY is missing. Add it to apps/api/.env (see Day 1).");
  process.exit(1);
}

// The "provider" knows how to talk to Google. The "model" is which brain we use.
const google = createGoogleGenerativeAI({ apiKey });
const modelName = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
const model = google(modelName);

// The system prompt: the customer never sees it, but the model obeys it.
const SYSTEM_PROMPT = [
  "You are Wakeel, the customer-service assistant of Al Noor Dental Clinic in Riyadh.",
  "Opening hours: Saturday to Thursday 9:00–21:00. Closed on Friday.",
  "A check-up costs 150 SAR. Teeth cleaning costs 300 SAR.",
  "Always reply in the same language the customer uses.",
  "Keep answers short: at most 2 sentences.",
].join("\n");

type Run = { title: string; prompt: string; system?: string; temperature: number };

async function ask({ title, prompt, system, temperature }: Run) {
  const started = Date.now();
  const result = await generateText({
    model,
    system,
    prompt,
    temperature,
  });
  const ms = Date.now() - started;
  const u = result.usage;

  console.log(`\n━━ ${title} ━━`);
  console.log(`Q: ${prompt}`);
  console.log(`A: ${result.text.trim()}`);
  console.log(
    `   tokens → input ${u.inputTokens ?? "?"} · output ${u.outputTokens ?? "?"} · total ${u.totalTokens ?? "?"}` +
      `   | temperature ${temperature} | ${ms} ms`,
  );
  return result;
}

console.log(`Model: ${modelName}`);

// 1 + 2. The same question in English and Arabic, with the clinic's system prompt.
await ask({
  title: "1. English question + system prompt",
  prompt: "Are you open on Friday? And how much is a cleaning?",
  system: SYSTEM_PROMPT,
  temperature: 0.2,
});
await ask({
  title: "2. Arabic question + same system prompt",
  prompt: "هل أنتم مفتوحون يوم الجمعة؟ وكم سعر تنظيف الأسنان؟",
  system: SYSTEM_PROMPT,
  temperature: 0.2,
});

// 3. Without the system prompt the model knows nothing about the clinic.
await ask({
  title: "3. Same English question WITHOUT a system prompt",
  prompt: "Are you open on Friday? And how much is a cleaning?",
  temperature: 0.2,
});

// 4. Temperature: low = safe and repeatable, high = creative and different each time.
const creative = "Suggest one short, catchy name for a coffee shop in Riyadh. Reply with the name only.";
for (const temperature of [0, 0, 1.5, 1.5]) {
  await ask({ title: `4. Temperature ${temperature}`, prompt: creative, temperature });
}

console.log(
  [
    "",
    "What to notice:",
    " • Test 1 vs 2: the same facts come back in the customer's language: that is the system prompt working.",
    " • Test 3: with no system prompt the model doesn't know the clinic and may confidently invent an answer.",
    "   This is why Wakeel will always give the model the business's real data (RAG, Day 8–10).",
    " • Input tokens: the system prompt is sent (and counted) on EVERY request, so keep it short.",
    " • Temperature 0 is the most predictable setting, but hosted models do not promise identical",
    "   output every time. Higher temperature = more variety. Support answers use a low value.",
    "",
  ].join("\n"),
);
