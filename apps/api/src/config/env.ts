/**
 * Reads process.env ONCE, checks it with zod, and exports a typed `env` object.
 *
 * WHY: process.env values are always strings (or undefined) and nothing checks
 * them. A typo like PORT=40OO or AI_PROVIDER=gemni would only blow up later,
 * somewhere random. Here we check everything at startup and stop with a clear
 * message ("fail fast"). Every other file imports `env` instead of touching
 * process.env, so there is one place that defines what config exists.
 */
import { z } from "zod";
import { AI_PROVIDERS, EMBEDDING_PROVIDERS } from "@wakeel/shared";

/** Treat `KEY=` (empty) the same as "not set". */
const optional = z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().optional());

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: optional, // comma-separated list; empty = allow all (fine for now, tightened on Day 26)

  MONGODB_URI: optional,
  MONGODB_DB: z.string().default("wakeel"),

  // Default "echo" so the API still runs where no AI key is set (e.g. Vercel today).
  AI_PROVIDER: z.enum(AI_PROVIDERS).default("echo"),
  AI_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.3),
  GEMINI_API_KEY: optional,
  GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
  GROQ_API_KEY: optional,
  GROQ_MODEL: z.string().default("openai/gpt-oss-120b"),
  OLLAMA_BASE_URL: z.string().url().default("http://localhost:11434"),
  OLLAMA_MODEL: z.string().default("qwen2.5:7b"),

  // Day 8: embeddings for the knowledge base. Empty provider = "gemini" when a
  // Gemini key is set, otherwise "none" (search off). See services/embeddings.ts.
  EMBEDDING_PROVIDER: z.preprocess((v) => (v === "" ? undefined : v), z.enum(EMBEDDING_PROVIDERS).optional()),
  EMBEDDING_MODEL: optional,
  // Must equal numDimensions of the Atlas vector index (npm run db:vector-index).
  EMBEDDING_DIMENSIONS: z.coerce.number().int().min(64).max(4096).default(768),

  // Day 6: logo uploads go to Cloudinary (free plan, no card). Empty = uploads disabled.
  CLOUDINARY_CLOUD_NAME: optional,
  CLOUDINARY_API_KEY: optional,
  CLOUDINARY_API_SECRET: optional,

  // Dashboard origin(s), comma-separated. Used by the CSRF check in middleware/auth.ts.
  APP_ORIGIN: z.string().default("http://localhost:3000"),
});

export type Env = z.infer<typeof schema>;

/**
 * Values pasted into a dashboard (like Vercel's) can carry an invisible space
 * or tab. MONGODB_DB="\twakeel" once silently created a second database with no
 * vector index, so every search found nothing. Trim every value first.
 */
function trimmed(source: NodeJS.ProcessEnv): Record<string, string | undefined> {
  return Object.fromEntries(Object.entries(source).map(([k, v]) => [k, v?.trim()]));
}

function loadEnv(): Env {
  const parsed = schema.safeParse(trimmed(process.env));
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    // Throwing here stops the server before it accepts any request.
    throw new Error(`Invalid environment variables:\n${problems}\nFix apps/api/.env (see .env.example).`);
  }
  return parsed.data;
}

export const env = loadEnv();
export const isProduction = env.NODE_ENV === "production" || !!process.env.VERCEL;
export const appOrigins = env.APP_ORIGIN.split(",").map((o) => o.trim().replace(/\/$/, "")).filter(Boolean);
