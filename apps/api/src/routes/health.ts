/**
 * GET /api/health — "is the service alive, and are its parts OK?"
 *
 * Used by: you (quick check), the dashboard status card, and later uptime
 * monitors. It returns 200 when everything works and 503 when a part is
 * broken, because monitoring tools look at the status code, not the JSON.
 *
 * It never returns secrets: only the provider NAME and model, never keys.
 */
import { Router } from "express";
import type { HealthResponse } from "@wakeel/shared";
import { env } from "../config/env.js";
import { pingDb } from "../db/mongo.js";
import { ai } from "../services/ai.js";
import { embeddings } from "../services/embeddings.js";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res) => {
  const db = await pingDb();
  const healthy = db.status !== "error"; // "not_configured" is allowed (e.g. Vercel before Day 12)

  const body: HealthResponse = {
    status: healthy ? "ok" : "degraded",
    service: "wakeel-api",
    version: "0.11.0",
    environment: env.NODE_ENV,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    ai: { provider: ai.provider, model: ai.model },
    embeddings: { provider: embeddings?.provider ?? "none", model: embeddings?.model ?? null, dimensions: embeddings?.dimensions ?? 0 },
    db,
  };
  res.status(healthy ? 200 : 503).json(body);
});
