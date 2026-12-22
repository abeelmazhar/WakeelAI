/**
 * Day 17: VAT INVOICES and LEADS, the agent's two new tools.
 *
 * Invoice  a simplified tax invoice (فاتورة ضريبية مبسطة) for one booking.
 *          The model only says WHICH booking; the server reads the saved
 *          price and computes every amount. A PDF is made from the saved
 *          invoice each time it is opened (not stored as a file).
 * Lead     "please call me back": a customer's name, mobile and what they
 *          need, for the team to follow up.
 *
 * MONEY = INTEGER HALALAS (1 SAR = 100 halalas). Computers store decimals in
 * binary, so 0.1 + 0.2 = 0.30000000000000004. Whole numbers are always
 * exact, so we add and multiply halalas and only turn them into "172.50"
 * when we print.
 *
 * VAT: Saudi Arabia's rate is 15%. The business's service prices are
 * WITHOUT VAT (the owner's choice, Day 17), so VAT is added on top:
 *   150.00 SAR + 15% VAT 22.50 = 172.50 SAR.
 */
import { z } from "zod";
import type { BookingChannel } from "./booking.js";

/** Saudi VAT rate, in percent. */
export const VAT_RATE_PERCENT = 15;

/**
 * VAT on an amount without VAT, rounded to the nearest halala (half up).
 *   15000 → 2250 (150.00 → 22.50)      333 → 50 (3.33 → 0.4995 → 0.50)
 * Rounding ONCE, on the line total, is what the invoice shows; amounts are
 * integers, so the multiplication is exact and only the division rounds.
 */
export function vatOf(netHalalas: number): number {
  if (!Number.isInteger(netHalalas) || netHalalas < 0) throw new Error("amount must be whole halalas, 0 or more");
  return Math.round((netHalalas * VAT_RATE_PERCENT) / 100);
}

/** The three numbers every invoice line and total has. */
export interface InvoiceAmounts {
  netHalalas: number; // without VAT
  vatHalalas: number;
  totalHalalas: number; // with VAT
}

export function invoiceAmounts(unitHalalas: number, quantity = 1): InvoiceAmounts {
  const net = unitHalalas * quantity;
  const vat = vatOf(net);
  return { netHalalas: net, vatHalalas: vat, totalHalalas: net + vat };
}

/** 17250 → "172.50" (always two decimals, as on an invoice). */
export const halalasToSar = (h: number) => `${Math.floor(h / 100)}.${String(h % 100).padStart(2, "0")}`;

/**
 * A Saudi VAT registration number: 15 digits, starting and ending with 3
 * (e.g. 310123456700003). It must be on every tax invoice.
 */
export const VAT_NUMBER_PATTERN = /^3\d{13}3$/;

/** "INV-000001": numbered per business, in order, with no gaps from deletions (invoices are never deleted). */
export const INVOICE_NUMBER_PREFIX = "INV-";
export const formatInvoiceNumber = (n: number) => `${INVOICE_NUMBER_PREFIX}${String(n).padStart(6, "0")}`;

export interface InvoiceLine {
  description: string;
  quantity: number;
  unitHalalas: number; // without VAT
  netHalalas: number;
  vatHalalas: number;
  totalHalalas: number;
}

/** What the dashboard gets about an invoice (GET /api/invoices). */
export interface Invoice extends InvoiceAmounts {
  id: string;
  number: string;
  issuedAt: string; // ISO
  vatRatePercent: number;
  bookingCode: string;
  appointment: { date: string; time: string };
  customerName: string;
  lines: InvoiceLine[];
  channel: BookingChannel;
}
export interface InvoicesResponse {
  invoices: Invoice[];
  /** Missing VAT number = the agent's invoice tool is not offered. */
  vatNumberSet: boolean;
}

// ── Leads ─────────────────────────────────────────────────────

export const LEAD_STATUSES = ["new", "contacted"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** How much of what the customer needs we keep (a line or two, not a document). */
export const LEAD_NEED_MAX = 300;

export interface Lead {
  id: string;
  customerName: string;
  customerPhone: string; // +9665…
  need: string;
  status: LeadStatus;
  channel: BookingChannel;
  createdAt: string;
  updatedAt: string;
}
export interface LeadsResponse {
  leads: Lead[];
}
export interface LeadResponse {
  lead: Lead;
}

/** PATCH /api/leads/:id: the team marks a lead as called (or back to new). */
export const leadStatusSchema = z.object({ status: z.enum(LEAD_STATUSES) });
export type LeadStatusInput = z.infer<typeof leadStatusSchema>;
