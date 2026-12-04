/**
 * Builds the Express app: the ORDER of app.use() calls is the order every
 * request travels through.
 *
 *   request
 *     → requestContext   (give it an ID, log it when done)
 *     → cors             (may this website call us?)
 *     → express.json     (turn the JSON body text into req.body)
 *     → routes           (/api/health, /api/chat)
 *     → notFoundHandler  (nothing matched → 404)
 *     → errorHandler     (anything that failed above → one clean JSON error)
 *   response
 *
 * This file only builds the app. Starting it is somewhere else:
 *   src/server.ts  → app.listen(4000) on your PC
 *   api/index.ts   → exported as a Vercel serverless function
 * Same app, two ways to run it.
 */
import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { requestContext } from "./middleware/requestContext.js";
import { chatRouter } from "./routes/chat.js";
import { healthRouter } from "./routes/health.js";

export const app = express();

// Don't advertise "X-Powered-By: Express": it tells attackers what to target.
app.disable("x-powered-by");

app.use(requestContext);

// CORS: browsers block a page on one domain (wakeel-web...) from calling an API
// on another (wakeel-api...) unless the API says that origin is allowed.
// Empty CORS_ORIGIN = allow all for now; Day 26 locks it down.
app.use(cors({ origin: env.CORS_ORIGIN ? env.CORS_ORIGIN.split(",").map((o) => o.trim()) : "*" }));

// Parse JSON bodies, max 100 KB: a bigger body is either a mistake or an attack.
app.use(express.json({ limit: "100kb" }));

app.get("/", (_req, res) => {
  res.json({ name: "Wakeel AI API", health: "/api/health" });
});
app.use("/api/health", healthRouter);
app.use("/api/chat", chatRouter);

app.use(notFoundHandler);
app.use(errorHandler);
