/**
 * POST /api/chat — send messages, get the AI's reply.
 *
 * The route is short on purpose. The middleware already did the hard parts:
 *   validate(chatRequestSchema) → body is guaranteed valid here
 *   errorHandler                → any AI failure becomes a clean 502/503
 * so this function only does the "business logic": call the AI, return JSON.
 * (From Day 10 this route adds the business's documents to the prompt: RAG.)
 */
import { Router } from "express";
import { chatRequestSchema, type ChatRequest, type ChatResponse } from "@wakeel/shared";
import { validate } from "../middleware/validate.js";
import { ai } from "../services/ai.js";

export const chatRouter = Router();

chatRouter.post("/", validate(chatRequestSchema), async (req, res) => {
  const { messages } = req.body as ChatRequest;
  const result: ChatResponse = await ai.chat(messages);
  res.json(result);
});
