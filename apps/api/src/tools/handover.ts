/**
 * Day 18: the HANDOVER tool. The agent calls it when a person should take
 * over: the customer is angry or upset, or asks for a real person.
 *
 * Like every tool it can only do one narrow thing: mark THIS chat (from
 * ToolContext, filled in by the server) as "needs human", with a reason and a
 * one-line summary for the team. It can't pick a chat, a person or a time.
 *
 * Why a tool and not a list of angry words? Customers write Arabic, English
 * and both, with sarcasm and typos; the model understands that much better.
 * The server adds one rule the model can't forget: two "I don't know"
 * answers in a row also hand the chat over (agentReply.ts).
 */
import { z } from "zod";
import { HANDOVER_REASONS } from "@wakeel/shared";
import { requestHuman } from "../services/handover.js";
import { defineTool } from "./types.js";

export const handOverToHuman = defineTool({
  name: "handOverToHuman",
  description:
    "Pass this chat to a member of the business's team, who will reply in this same chat. Use it when the customer is angry, upset or complaining, " +
    "or asks to talk to a real person, a manager or the staff. After it, the AI stops answering this chat.",
  input: z.object({
    reason: z.enum(HANDOVER_REASONS.filter((r) => r !== "stuck") as ["angry", "asked_for_human"]).describe("angry = upset or complaining; asked_for_human = wants a person"),
    summary: z.string().trim().min(1).max(200).describe("One short sentence for the team: what the customer needs, in the customer's language."),
  }),
  async run(ctx, { reason, summary }) {
    const tellCustomer = "Tell the customer, in one or two sentences, that a member of the team will reply in this chat. Don't promise a time, and don't try to solve the problem yourself.";
    // The dashboard's test chat isn't saved: nothing to hand over, but the owner sees the tool work.
    if (!ctx.conversationPublicId) return { handedOver: true, testChat: true, tellCustomer };
    await requestHuman({ businessId: ctx.businessId, publicId: ctx.conversationPublicId }, reason, summary, ctx.now);
    return { handedOver: true, tellCustomer };
  },
});
