import { Router } from "express";
import type { HealthResponse } from "@wakeel/shared";

export const healthRouter = Router();

healthRouter.get("/", (_req, res) => {
  const body: HealthResponse = {
    status: "ok",
    service: "wakeel-api",
    version: "0.1.0",
    timestamp: new Date().toISOString(),
  };
  res.json(body);
});
