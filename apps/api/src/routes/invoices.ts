/**
 * Day 17: VAT invoices.
 *
 *   GET /api/invoices              the invoices, newest first        any role
 *   GET /api/invoices/:id/pdf      one invoice as a PDF              any role
 *   GET /api/i/:token              the CUSTOMER's link to the PDF    no login
 *
 * Invoices are ISSUED by the agent (tools/invoices.ts) and never edited or
 * deleted here: a tax invoice is a record.
 *
 * The customer's link has no login (a website visitor has no account). It is
 * protected by its token: 18 random bytes, like a "share with link" URL. The
 * token alone finds the invoice, so it is not guessable, it is never shown in
 * the dashboard's JSON, and the response asks not to be cached or indexed.
 */
import { Router, type Response } from "express";
import type { InvoicesResponse } from "@wakeel/shared";
import { collections, type InvoiceDoc } from "../db/collections.js";
import { notFound } from "../lib/errors.js";
import { idParam } from "../lib/params.js";
import { toInvoice } from "../lib/present.js";
import { authOf, requireAuth, sameOrigin } from "../middleware/auth.js";
import { renderInvoicePdf } from "../services/invoicePdf.js";

/** At most this many invoices per list (pagination comes with more data). */
const LIST_LIMIT = 200;
const TOKEN = /^[A-Za-z0-9_-]{24}$/;

async function sendPdf(res: Response, inv: InvoiceDoc) {
  const pdf = await renderInvoicePdf(inv);
  res
    .status(200)
    .set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${inv.number}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
      "Referrer-Policy": "no-referrer",
    })
    .send(pdf);
}

export const invoicesRouter = Router();
invoicesRouter.use(sameOrigin, requireAuth);

invoicesRouter.get("/", async (req, res) => {
  const { businessId } = authOf(req);
  const { invoices, businesses } = await collections();
  const [list, business] = await Promise.all([
    invoices.find({ businessId }).sort({ seq: -1 }).limit(LIST_LIMIT).toArray(),
    businesses.findOne({ _id: businessId }, { projection: { vatNumber: 1 } }),
  ]);
  res.json({ invoices: list.map(toInvoice), vatNumberSet: !!business?.vatNumber } satisfies InvoicesResponse);
});

invoicesRouter.get("/:id/pdf", async (req, res) => {
  const { invoices } = await collections();
  const inv = await invoices.findOne({ _id: idParam(req.params.id, "Invoice"), businessId: authOf(req).businessId }); // ← _id AND businessId
  if (!inv) throw notFound("Invoice");
  await sendPdf(res, inv);
});

export const invoiceFileRouter = Router();

invoiceFileRouter.get("/:token", async (req, res) => {
  const token = String(req.params.token).replace(/\.pdf$/i, "");
  if (!TOKEN.test(token)) throw notFound("Invoice");
  const { invoices } = await collections();
  const inv = await invoices.findOne({ publicToken: token });
  if (!inv) throw notFound("Invoice");
  await sendPdf(res, inv);
});
