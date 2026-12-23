/**
 * Day 15: the BOOKING TOOLS. The first tools that CHANGE data, so they are
 * designed defensively ("safe tools"):
 *
 *  1. Narrow inputs, checked by zod before our code runs: a service id, a
 *     real date, an HH:MM time, a Saudi mobile number. Anything else never
 *     reaches the database.
 *  2. The server is the source of truth. createBooking computes the free
 *     times again; the model can't book a closed day or a taken time by
 *     saying it's free.
 *  3. Identity from the server: the business comes from ToolContext, never
 *     from the model. A service id from another business is "not found".
 *  4. Cancelling needs the booking code AND the phone it was booked with, and
 *     a wrong code and a wrong phone give the SAME answer: a stranger can't
 *     cancel someone else's booking, or learn that a code exists.
 *  5. Limits: 60 days ahead, 1 hour's notice, 3 upcoming bookings per phone.
 *  6. Failures are RESULTS, not crashes: { booked: false, reason, alternatives }
 *     lets the model say "16:30 was just taken, 17:00 or 17:30?".
 *  7. Results carry only what the customer may hear: no other customers'
 *     names, no internal ids beyond what the next call needs.
 *  8. Day 16: the name and mobile must be in the customer's own messages. The
 *     model sometimes invents missing details; the server refuses them.
 */
import { z } from "zod";
import { BOOKING_CODE_PATTERN, BOOKING_MAX_DAYS_AHEAD, formatSar, isRealDate, normalizeSaudiPhone } from "@wakeel/shared";
import { collections } from "../db/collections.js";
import { availability, book, dateProblem, findActiveService } from "../services/bookings.js";
import { requestCancel } from "../services/approvals.js";
import { wroteName, wrotePhone } from "./saidByCustomer.js";
import { defineTool } from "./types.js";

const serviceId = z.string().regex(/^[a-f\d]{24}$/i, "a service id from the services list").describe("The id of the service, from the services list in your instructions.");
const date = z.string().refine(isRealDate, "a date as YYYY-MM-DD").describe("The date, YYYY-MM-DD.");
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

export const checkAvailability = defineTool({
  name: "checkAvailability",
  description:
    "Get the free appointment times for one service, from the business's real calendar (opening hours and existing bookings). " +
    "Use it whenever a customer wants to book or asks when they can come. Never guess free times.",
  input: z.object({
    serviceId,
    date: date.describe("First date to check, YYYY-MM-DD."),
    days: z.number().int().min(1).max(7).optional().describe("How many days from that date, 1-7. Default 1."),
  }),
  async run(ctx, input) {
    const service = await findActiveService(ctx.businessId, input.serviceId);
    if (!service) throw new Error("unknown service id: use an id from the services list");
    const problem = dateProblem(input.date, ctx.now);
    if (problem) throw new Error(problem);
    const days = await availability(ctx.businessId, service, input.date, input.days ?? 1, ctx.now);
    return {
      service: { name: service.name, durationMinutes: service.durationMinutes, price: service.priceHalalas === null ? null : formatSar(service.priceHalalas) },
      // Each time is a START time in Saudi Arabia. Empty = nothing free that day (or closed).
      days,
      bookableUntil: `${BOOKING_MAX_DAYS_AHEAD} days ahead`,
    };
  },
});

export const createBooking = defineTool({
  name: "createBooking",
  description:
    "Book an appointment. Call it ONLY after the customer has given their name and mobile number AND clearly confirmed the service, date and time (one message that asks to book and gives all of these counts as confirmed). " +
    "The result says whether it worked: only tell the customer it is booked if booked is true, and give them the booking code.",
  input: z.object({
    serviceId,
    date,
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:MM, 24-hour").describe("Start time, HH:MM 24-hour, one of the free times from checkAvailability."),
    customerName: z.string().trim().min(2).max(60).regex(/^[^<>\n\r]*$/).describe("The customer's full name."),
    customerPhone: phone,
    notes: z.string().trim().max(200).regex(/^[^<>]*$/).optional().describe("Anything the customer asked to note, short. Optional."),
  }),
  async run(ctx, input) {
    const service = await findActiveService(ctx.businessId, input.serviceId);
    if (!service) throw new Error("unknown service id: use an id from the services list");
    if (ctx.customerText !== null) {
      const missing = [!wroteName(ctx.customerText, input.customerName) && "full name", !wrotePhone(ctx.customerText, input.customerPhone) && "mobile number"].filter(Boolean);
      if (missing.length) return { booked: false, reason: "missing_details", message: `The customer has not given their ${missing.join(" and ")} in this chat. Nothing was booked. Ask for it; never make it up.` };
    }
    const r = await book(
      ctx.businessId,
      { service, date: input.date, time: input.time, customerName: input.customerName, customerPhone: input.customerPhone, notes: input.notes ?? "", channel: ctx.channel, conversationPublicId: ctx.conversationPublicId },
      ctx.now,
    );
    if (!r.ok) return { booked: false, reason: r.reason, message: r.message, ...(r.alternatives && { otherFreeTimesThatDay: r.alternatives }) };
    const b = r.booking;
    return { booked: true, code: b.code, service: b.serviceName, date: b.date, time: b.time, durationMinutes: b.durationMinutes, name: b.customerName };
  },
});

export const cancelBooking = defineTool({
  name: "cancelBooking",
  description:
    "Ask to cancel a customer's appointment. Needs the booking code (like BK-7Q4M2X) AND the mobile number it was booked with: ask the customer for both. " +
    "A cancellation is NOT done straight away: it is sent to the team for approval. When approvalRequested is true, tell the customer the request was sent " +
    "to the team and they will see the answer in this chat. Never say the appointment is cancelled.",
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
    // Day 19: like createBooking and createInvoice, the mobile must be one the customer typed, not one the model made up.
    if (ctx.customerText !== null && !wrotePhone(ctx.customerText, input.customerPhone)) {
      return { cancelled: false, reason: "missing_details", message: "The customer has not given the booking's mobile number in this chat. Nothing was cancelled. Ask for it; never make it up." };
    }
    const { bookings } = await collections();
    const b = await bookings.findOne({ businessId: ctx.businessId, code: input.code });
    // Same answer for "no such code", "wrong phone" and "already cancelled": nothing to learn by guessing.
    if (!b || b.customerPhone !== input.customerPhone || b.status !== "booked") return { cancelled: false, message: NOT_FOUND };
    if (b.start <= ctx.now) return { cancelled: false, message: "This appointment has already started or passed, so it can't be cancelled in the chat." };
    // Day 19: cancelling is a RISKY action: it waits on the Approvals page until a person decides.
    const { created } = await requestCancel(b, { channel: ctx.channel, conversationPublicId: ctx.conversationPublicId, now: ctx.now });
    return {
      cancelled: false,
      approvalRequested: true,
      alreadyWaiting: !created,
      code: b.code,
      service: b.serviceName,
      date: b.date,
      time: b.time,
      tellCustomer: "Your cancellation request was sent to our team for approval. You will see their answer here in this chat.",
    };
  },
});
