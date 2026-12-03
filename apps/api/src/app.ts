import cors from "cors";
import express from "express";
import { healthRouter } from "./routes/health.js";
import { chatRouter } from "./routes/chat.js";

export const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN?.split(",") ?? "*" }));
app.use(express.json({ limit: "1mb" }));

app.get("/", (_req, res) => {
  res.json({ name: "Wakeel AI API", docs: "/api/health" });
});
app.use("/api/health", healthRouter);
app.use("/api/chat", chatRouter);

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});
