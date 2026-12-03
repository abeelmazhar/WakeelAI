import { Router } from "express";
import { createAIProvider } from "@wakeel/ai";
import type { ChatRequest, ChatResponse } from "@wakeel/shared";

export const chatRouter = Router();

chatRouter.post("/", async (req, res) => {
  const { messages } = (req.body ?? {}) as Partial<ChatRequest>;
  if (!Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({ error: "messages must be a non-empty array" });
    return;
  }
  try {
    const ai = createAIProvider();
    const reply = await ai.chat(messages);
    const body: ChatResponse = { reply, provider: ai.name };
    res.json(body);
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "AI provider error" });
  }
});
