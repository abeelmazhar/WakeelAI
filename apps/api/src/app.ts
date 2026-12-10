/**
 * Builds the Express app: the ORDER of app.use() calls is the order every
 * request travels through.
 *
 *   request
 *     → requestContext   (give it an ID, log it when done)
 *     → cors             (may this website call us?)
 *     → express.json     (turn the JSON body text into req.body)
 *     → cookieParser     (turn the Cookie header into req.cookies)
 *     → routes           (/api/health, /api/chat, /api/auth, /api/team, /api/business, /api/knowledge, /api/agent)
 *         (logged-in routes add: sameOrigin → requireAuth → requireRole)
 *     → notFoundHandler  (nothing matched → 404)
 *     → errorHandler     (anything that failed above → one clean JSON error)
 *   response
 *
 * This file only builds the app. Starting it is somewhere else:
 *   src/server.ts  → app.listen(4000) on your PC
 *   api/index.ts   → exported as a Vercel serverless function
 * Same app, two ways to run it.
 */
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { requestContext } from "./middleware/requestContext.js";
import { agentRouter } from "./routes/agent.js";
import { authRouter } from "./routes/auth.js";
import { businessRouter } from "./routes/business.js";
import { knowledgeRouter } from "./routes/knowledge.js";
import { chatRouter } from "./routes/chat.js";
import { healthRouter } from "./routes/health.js";
import { teamRouter } from "./routes/team.js";

export const app = express();

// Don't advertise "X-Powered-By: Express": it tells attackers what to target.
app.disable("x-powered-by");

app.use(requestContext);

// CORS: browsers block a page on one domain (wakeel-web...) from calling an API
// on another (wakeel-api...) unless the API says that origin is allowed.
// Empty CORS_ORIGIN = allow all for now; Day 26 locks it down.
// Note: we do NOT enable `credentials`, so other sites can never call us WITH
// the login cookie. The dashboard doesn't need CORS at all: it reaches the API
// through its own domain (Next.js rewrites /api/* → this API), so the cookie is
// "first-party". See apps/web/next.config.ts.
app.use(cors({ origin: env.CORS_ORIGIN ? env.CORS_ORIGIN.split(",").map((o) => o.trim()) : "*" }));

// Parse JSON bodies, max 100 KB: a bigger body is either a mistake or an attack.
app.use(express.json({ limit: "100kb" }));

// Reads the Cookie header into req.cookies, e.g. req.cookies.wakeel_sid.
app.use(cookieParser());

app.get("/", (_req, res) => {
  res.json({ name: "Wakeel AI API", health: "/api/health" });
});
app.use("/api/health", healthRouter);
app.use("/api/chat", chatRouter);
app.use("/api/auth", authRouter);
app.use("/api/team", teamRouter);
app.use("/api/business", businessRouter);
app.use("/api/knowledge", knowledgeRouter);
app.use("/api/agent", agentRouter);

app.use(notFoundHandler);
app.use(errorHandler);
