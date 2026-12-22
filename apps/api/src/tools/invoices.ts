/**
 * Day 17: the INVOICE and LEAD tools. Same "safe tool" rules as Day 15:
 *
 *  1. The model never sends an amount. createInvoice takes a booking code;
 *     the server reads the booking's saved price and computes the VAT and
 *     the total (services/invoices.ts). A model can't make 150 SAR cost 1.
 *  2. Proof of who is asking: the booking code AND the mobile it was booked
 *     with, like cancelling. A wrong code and a wrong phone give the same
 *     answer, so a stranger learns nothing. The mobile must also be in the
 *     customer's own messages: measured on Day 17, asked "an invoice for
 *     BK-…" with no number, the model called the tool anyway (with a number
 *     the customer never gave).
 *  3. One invoice per booking: asking again returns the same invoice.
 *  4. saveLead: the name and mobile must be in the customer's own messages
 *     (the Day 16 check), so the team never calls an invented number.
 *  5. The business comes from ToolContext (the server), never from the model.
 */
import { z } from "zod";
import { BOOKING_CODE_PATTERN, LEAD_NEED_MAX, halalasToSar, normalizeSaudiPhone } from "@wakeel/shared";
import { collections } from "../db/collections.js";
import { invoiceLink, issueInvoice, saveLead as storeLead } from "../services/invoices.js";
import { wroteName, wrotePhone } from "./saidByCustomer.js";
import { defineTool } from "./types.js";

const phone = z
  .string()
  .max(20)
  .transform((v, ctx) => {
    const p = normalizeSaudiPhone(v);
    if (!p) ctx.addIssue({ code: "custom", message: "a Saudi phone number, e.g. 05XXXXXXXX" });
    return p ?? z.NEVER;
  })
  .describe("The customer's mobile number, e.g. 0551234567 or +966551234567.");

const NOT_FOUND = "No booking matches this code and phone number. Ask the customer to check both.";

export const createInvoice = defineTool({
  name: "createInvoice",
  description:
    "Issue a VAT invoice (simplified tax invoice, PDF) for one of the customer's appointments. Needs the booking code (like BK-7Q4M2X) AND the mobile number it was booked with: ask the customer for both. " +
    "The server computes all amounts. Give the customer the invoice number, the total and the link exactly as returned. Asking again for the same booking returns the same invoice.",
  input: z.object({
    code: z
      .string()
      .trim()
      .transform((c) => c.toUpperCase())
      .refine((c) => BOOKING_CODE_PATTERN.test(c), "a booking code like BK-7Q4M2X")
      .describe("The booking code, like BK-7Q4M2X."),
    customerPhone: phone,
  }),
  async run(ctx, input) {
    if (ctx.customerText !== null && !wrotePhone(ctx.customerText, input.customerPhone)) {
      return { issued: false, reason: "missing_details", message: "The customer has not given the mobile number of the booking in this chat. Nothing was issued. Ask for it; never make it up." };
    }
    const { bookings } = await collections();
    const booking = await bookings.findOne({ businessId: ctx.businessId, code: input.code });
    if (!booking || booking.customerPhone !== input.customerPhone) return { issued: false, message: NOT_FOUND };
    const r = await issueInvoice(booking, { channel: ctx.channel, conversationPublicId: ctx.conversationPublicId, now: ctx.now });
    if (!r.ok) return { issued: false, reason: r.reason, message: r.message };
    const inv = r.invoice;
    return {
      issued: true,
      alreadyIssued: !r.created,
      number: inv.number,
      service: inv.lines[0]?.description,
      priceWithoutVat: `${halalasToSar(inv.netHalalas)} SAR`,
      vat: `${halalasToSar(inv.vatHalalas)} SAR (${inv.vatRatePercent}%)`,
      totalWithVat: `${halalasToSar(inv.totalHalalas)} SAR`,
      link: invoiceLink(inv),
    };
  },
});

export const saveLead = defineTool({
  name: "saveLead",
  description:
    "Save a customer who wants the business's team to contact them (a call back, a quote, more details, or something you can't do in the chat). " +
    "Needs the customer's full name, mobile number and what they need, all from the customer. Only say the team will contact them if saved is true.",
  input: z.object({
    customerName: z.string().trim().min(2).max(60).regex(/^[^<>\n\r]*$/).describe("The customer's full name."),
    customerPhone: phone,
    need: z.string().trim().min(3).max(LEAD_NEED_MAX).regex(/^[^<>]*$/).describe("What the customer wants, in one short sentence, in their language."),
  }),
  async run(ctx, input) {
    if (ctx.customerText !== null) {
      const missing = [!wroteName(ctx.customerText, input.customerName) && "full name", !wrotePhone(ctx.customerText, input.customerPhone) && "mobile number"].filter(Boolean);
      if (missing.length) return { saved: false, reason: "missing_details", message: `The customer has not given their ${missing.join(" and ")} in this chat. Nothing was saved. Ask for it; never make it up.` };
    }
    const { created } = await storeLead(ctx.businessId, input, { channel: ctx.channel, conversationPublicId: ctx.conversationPublicId, now: ctx.now });
    return { saved: true, updatedExisting: !created, name: input.customerName };
  },
});
