/**
 * Day 1 — key checker.
 *
 * Reads apps/api/.env and makes one tiny, free request to each service to
 * prove the key works. It never prints a secret: only "OK" or the reason
 * it failed.
 *
 * Run:  npm run check:keys -w @wakeel/api
 */
import { MongoClient } from "mongodb";

type Result = { name: string; ok: boolean; detail: string };

const env = process.env;

async function check(name: string, required: string[], run: () => Promise<string>): Promise<Result> {
  const missing = required.filter((k) => !env[k]);
  if (missing.length) return { name, ok: false, detail: `missing ${missing.join(", ")} in .env` };
  try {
    return { name, ok: true, detail: await run() };
  } catch (err) {
    return { name, ok: false, detail: err instanceof Error ? err.message : String(err) };
  }
}

async function getJson(url: string, headers: Record<string, string>) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
  return res.json() as Promise<any>;
}

const checks: Promise<Result>[] = [
  check("MongoDB Atlas", ["MONGODB_URI"], async () => {
    const client = new MongoClient(env.MONGODB_URI!, { serverSelectionTimeoutMS: 10_000 });
    try {
      await client.connect();
      await client.db(env.MONGODB_DB ?? "wakeel").command({ ping: 1 });
      return `connected, database "${env.MONGODB_DB ?? "wakeel"}"`;
    } finally {
      await client.close();
    }
  }),

  check("Gemini", ["GEMINI_API_KEY"], async () => {
    // A model can still be listed but closed to new users, so we send a real
    // 1-word request instead of only reading the model list.
    const model = env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": env.GEMINI_API_KEY!, "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Reply with: ok" }] }] }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      throw new Error(`model ${model}: HTTP ${res.status} ${body.error?.message?.slice(0, 120) ?? ""}`);
    }
    return `key valid, model ${model} answered`;
  }),

  check("Groq", ["GROQ_API_KEY"], async () => {
    const data = await getJson("https://api.groq.com/openai/v1/models", {
      Authorization: `Bearer ${env.GROQ_API_KEY}`,
    });
    const model = env.GROQ_MODEL ?? "openai/gpt-oss-120b";
    const found = data.data?.some((m: { id: string }) => m.id === model);
    return found ? `key valid, model ${model} available` : `key valid, but model ${model} not in your list`;
  }),

  check("Cloudinary", ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"], async () => {
    const auth = Buffer.from(`${env.CLOUDINARY_API_KEY}:${env.CLOUDINARY_API_SECRET}`).toString("base64");
    await getJson(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/ping`, {
      Authorization: `Basic ${auth}`,
    });
    return `connected to cloud "${env.CLOUDINARY_CLOUD_NAME}"`;
  }),

  check("JWT secret", ["JWT_SECRET"], async () => {
    if (env.JWT_SECRET!.length < 32) throw new Error("too short — use at least 32 random characters");
    return `set (${env.JWT_SECRET!.length} characters)`;
  }),
];

// Ollama is optional: only check it when it is the chosen provider.
if (env.AI_PROVIDER === "ollama") {
  checks.push(
    check("Ollama (optional)", ["OLLAMA_BASE_URL"], async () => {
      const data = await getJson(`${env.OLLAMA_BASE_URL}/api/tags`, {});
      return `running, ${data.models?.length ?? 0} model(s) installed`;
    }),
  );
}

const results = await Promise.all(checks);
console.log(`\nWakeel AI — key check (AI_PROVIDER=${env.AI_PROVIDER ?? "not set"})\n`);
for (const r of results) console.log(`  ${r.ok ? "✅" : "❌"} ${r.name.padEnd(18)} ${r.detail}`);
const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `\n${failed} check(s) need attention.\n` : "\nAll keys work. Day 1 done ✅\n");
process.exit(failed ? 1 : 0);
