/**
 * Day 17: issue an invoice for a booking, and save a lead.
 *
 * INVOICE NUMBERS. A tax invoice number must be unique and in order. "Read
 * the last number, add 1, insert" has a gap: two invoices issued at the
 * same moment both read 41 and both try 42. The UNIQUE index on
 * (businessId, seq) closes it: the database accepts one 42, the other insert
 * fails with a duplicate-key error, and we simply try again with 43. The
 * same idea as Day 15's slots (no double booking).
 *
 * ONE INVOICE PER BOOKING, by another unique index: asking twice (or two
 * requests at once) returns the same invoice instead of making a second one.
 */
import { randomBytes } from "node:crypto";
import { MongoServerError, ObjectId } from "mongodb";
import { CITIES, VAT_RATE_PERCENT, formatInvoiceNumber, invoiceAmounts, type BookingChannel } from "@wakeel/shared";
import { appOrigins } from "../config/env.js";
import { collections, type BookingDoc, type InvoiceDoc, type LeadDoc } from "../db/collections.js";

/** How many times we retry when another invoice took the same number. */
const NUMBER_RETRIES = 10;

export type IssueResult =
  | { ok: true; invoice: InvoiceDoc; created: boolean }
  | { ok: false; reason: "no_vat_number" | "no_price" | "cancelled"; message: string };

interface IssueMeta {
  channel: BookingChannel;
  conversationPublicId?: string;
  now: Date;
}

/** The customer's link: the dashboard's address (it forwards /api to the API, Day 4). */
export const invoiceLink = (inv: Pick<InvoiceDoc, "publicToken">) => `${appOrigins[0]}/api/i/${inv.publicToken}`;

const cityName = (city?: string, other?: string) => (city === "other" ? (other ?? "") : city && (CITIES as readonly string[]).includes(city) ? city.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "");

export async function issueInvoice(booking: BookingDoc, meta: IssueMeta): Promise<IssueResult> {
  const { businesses, invoices } = await collections();
  const businessId = booking.businessId;

  const existing = await invoices.findOne({ businessId, bookingId: booking._id });
  if (existing) return { ok: true, invoice: existing, created: false };

  if (booking.status !== "booked") return { ok: false, reason: "cancelled", message: "This booking was cancelled, so it has no invoice." };
  if (booking.priceHalalas === null) return { ok: false, reason: "no_price", message: "This service has no fixed price, so the team will send the invoice." };
  const business = await businesses.findOne({ _id: businessId }, { projection: { name: 1, vatNumber: 1, city: 1, cityOther: 1, phone: 1 } });
  if (!business?.vatNumber) return { ok: false, reason: "no_vat_number", message: "This business can't issue tax invoices yet." };

  const line = { description: booking.serviceName, quantity: 1, unitHalalas: booking.priceHalalas, ...invoiceAmounts(booking.priceHalalas, 1) };
  const base: Omit<InvoiceDoc, "_id" | "seq" | "number" | "publicToken"> = {
    businessId,
    bookingId: booking._id,
    bookingCode: booking.code,
    appointment: { date: booking.date, time: booking.time },
    seller: { name: business.name, vatNumber: business.vatNumber, city: cityName(business.city, business.cityOther), ...(business.phone && { phone: business.phone }) },
    customerName: booking.customerName,
    customerPhone: booking.customerPhone,
    lines: [line],
    netHalalas: line.netHalalas,
    vatHalalas: line.vatHalalas,
    totalHalalas: line.totalHalalas,
    vatRatePercent: VAT_RATE_PERCENT,
    channel: meta.channel,
    ...(meta.conversationPublicId && { conversationPublicId: meta.conversationPublicId }),
    issuedAt: meta.now,
  };

  for (let attempt = 0; attempt < NUMBER_RETRIES; attempt++) {
    const last = await invoices.find({ businessId }, { projection: { seq: 1 } }).sort({ seq: -1 }).limit(1).next();
    const seq = (last?.seq ?? 0) + 1;
    const doc: InvoiceDoc = { _id: new ObjectId(), ...base, seq, number: formatInvoiceNumber(seq), publicToken: randomBytes(18).toString("base64url") };
    try {
      await invoices.insertOne(doc);
      return { ok: true, invoice: doc, created: true };
    } catch (err) {
      if (!(err instanceof MongoServerError) || err.code !== 11000) throw err;
      // Same booking at the same moment: the other request won; return its invoice.
      if (err.keyPattern?.bookingId) {
        const won = await invoices.findOne({ businessId, bookingId: booking._id });
        if (won) return { ok: true, invoice: won, created: false };
      }
      // Same number: someone else took it. Read the last number again.
    }
  }
  throw new Error("could not get a free invoice number");
}

/** Day 17: the invoice tool is only offered to a business with a VAT number (a tax invoice must show it). */
export async function hasVatNumber(businessId: ObjectId): Promise<boolean> {
  const { businesses } = await collections();
  return !!(await businesses.findOne({ _id: businessId }, { projection: { vatNumber: 1 } }))?.vatNumber;
}

// ── Leads ─────────────────────────────────────────────────────

/**
 * Save "please contact me". The same phone with an open (new) lead updates
 * that lead instead of making another: a customer who asks twice is one
 * person to call, with their latest need.
 */
export async function saveLead(
  businessId: ObjectId,
  input: { customerName: string; customerPhone: string; need: string },
  meta: IssueMeta,
): Promise<{ lead: LeadDoc; created: boolean }> {
  const { leads } = await collections();
  const updated = await leads.findOneAndUpdate(
    { businessId, customerPhone: input.customerPhone, status: "new" },
    { $set: { customerName: input.customerName, need: input.need, updatedAt: meta.now } },
    { returnDocument: "after" },
  );
  if (updated) return { lead: updated, created: false };
  const doc: LeadDoc = {
    _id: new ObjectId(),
    businessId,
    ...input,
    status: "new",
    channel: meta.channel,
    ...(meta.conversationPublicId && { conversationPublicId: meta.conversationPublicId }),
    createdAt: meta.now,
    updatedAt: meta.now,
  };
  await leads.insertOne(doc);
  return { lead: doc, created: true };
}
