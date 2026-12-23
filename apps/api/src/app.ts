/**
 * Builds the Express app: the ORDER of app.use() calls is the order every
 * request travels through.
 *
 *   request
 *     → requestContext   (give it an ID, log it when done)
 *     → cors             (may this website call us?)
 *     → express.json     (turn the JSON body text into req.body)
 *     → cookieParser     (turn the Cookie header into req.cookies)
 *     → routes           (/api/health, /api/chat, /api/auth, /api/team, /api/business, /api/knowledge, /api/agent, /api/widget)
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
import { actionsRouter } from "./routes/actions.js";
import { approvalsRouter } from "./routes/approvals.js";
import { agentRouter } from "./routes/agent.js";
import { authRouter } from "./routes/auth.js";
import { businessRouter } from "./routes/business.js";
import { knowledgeRouter } from "./routes/knowledge.js";
import { chatRouter } from "./routes/chat.js";
import { conversationsRouter } from "./routes/conversations.js";
import { bookingsRouter } from "./routes/bookings.js";
import { healthRouter } from "./routes/health.js";
import { invoiceFileRouter, invoicesRouter } from "./routes/invoices.js";
import { leadsRouter } from "./routes/leads.js";
import { teamRouter } from "./routes/team.js";
import { widgetRouter } from "./routes/widget.js";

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
//
// Day 11: the website widget runs on the BUSINESSES' websites, which we can't
// list here, so /api/widget gets its own "any website" CORS. Each business
// limits it to its own websites inside the route (allowedOrigins).
const apiCors = cors({ origin: env.CORS_ORIGIN ? env.CORS_ORIGIN.split(",").map((o) => o.trim()) : "*" });
const widgetCors = cors({ origin: "*", maxAge: 600 }); // maxAge: the browser skips the OPTIONS check for 10 min
app.use((req, res, next) => (req.path.startsWith("/api/widget/") ? widgetCors(req, res, next) : apiCors(req, res, next)));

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
app.use("/api/widget", widgetRouter);
app.use("/api/conversations", conversationsRouter); // Day 12: the Inbox
app.use("/api/bookings", bookingsRouter); // Day 15: services + bookings
app.use("/api/actions", actionsRouter); // Day 16: the Action Log
app.use("/api/approvals", approvalsRouter); // Day 19: risky actions wait for a person
app.use("/api/invoices", invoicesRouter); // Day 17: VAT invoices (dashboard)
app.use("/api/i", invoiceFileRouter); // Day 17: the customer's invoice link (no login, secret token)
app.use("/api/leads", leadsRouter); // Day 17: "please call me" leads

app.use(notFoundHandler);
app.use(errorHandler);
