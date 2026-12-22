/**
 * Day 17: draw an invoice as a PDF, with pdfkit.
 *
 * The PDF is made ON DEMAND from the saved invoice (services/invoices.ts),
 * each time someone opens it. The saved invoice is the source of truth;
 * the PDF is only one way of showing it. Nothing to store, nothing to get
 * out of sync, and a better layout later changes every old invoice too.
 *
 * ARABIC in a PDF is the hard part. Two problems:
 *   1. Shaping: Arabic letters change shape by position (ع ـعـ ـع). A font
 *      engine must join them. pdfkit uses fontkit, which does this, but only
 *      with a font that HAS Arabic letters (the built-in PDF fonts don't).
 *      We embed IBM Plex Sans Arabic, the dashboard's own font (free, OFL).
 *   2. Direction: Arabic runs right-to-left, numbers and Latin words inside
 *      it run left-to-right ("رقم الفاتورة: INV-000001"). pdfkit has no
 *      bidi algorithm, so drawLine() below splits a line into runs (Arabic /
 *      Latin+numbers / other) and places them from the right edge, each run
 *      shaped on its own. Enough for one-line labels and values, which is
 *      all an invoice has.
 *
 * The QR code is the one ZATCA (the Saudi tax authority) asks for on a
 * simplified tax invoice: seller name, VAT number, time, total and VAT,
 * encoded as TLV (tag, length, value) bytes in base64. Any ZATCA app can
 * read it. (Phase 2, "Fatoorah" e-invoicing, also needs the invoice to be
 * signed and sent to ZATCA: a later step, noted as a limit.)
 */
import { readFileSync } from "node:fs";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { halalasToSar, localDateParts, maskPhones, minutesToTime } from "@wakeel/shared";
import type { InvoiceDoc } from "../db/collections.js";

type Doc = InstanceType<typeof PDFDocument>;

// ── Fonts (read once per process) ─────────────────────────────

const FONT_FILES = { ar: "plex-arabic-400", arB: "plex-arabic-700", la: "plex-latin-400", laB: "plex-latin-700" } as const;
type FontKey = keyof typeof FONT_FILES;
let fonts: Record<FontKey, Buffer> | null = null;
function loadFonts(): Record<FontKey, Buffer> {
  // src/services → ../../assets (also dist/services → ../../assets). vercel.json includes assets/**.
  fonts ??= Object.fromEntries(
    Object.entries(FONT_FILES).map(([k, f]) => [k, readFileSync(new URL(`../../assets/fonts/${f}.woff`, import.meta.url))]),
  ) as Record<FontKey, Buffer>;
  return fonts;
}

// ── Bidi: one line of mixed Arabic and Latin ──────────────────

const AR = "\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF";
const HAS_AR = new RegExp(`[${AR}]`);
/** Runs: Arabic words (with the spaces between them) | Latin words and numbers (with their spaces and . , % - /) | any other one character. */
const RUN = new RegExp(`[${AR}]+(?:[ \\u0640]+[${AR}]+)*|[A-Za-z0-9\\u00C0-\\u024F](?:[A-Za-z0-9\\u00C0-\\u024F.,:%/+_@'&#-]| (?=[A-Za-z0-9\\u00C0-\\u024F]))*|[^]`, "gu");
const FIRST_STRONG = new RegExp(`[${AR}A-Za-z]`);
/** In right-to-left text a "(" is drawn as ")": brackets are mirrored. */
const MIRROR: Record<string, string> = { "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<" };

const isArabic = (s: string) => HAS_AR.test(s);
/** The paragraph direction: from its first Arabic or Latin letter (digits alone = left-to-right). */
export const isRtl = (text: string) => isArabic(text.match(FIRST_STRONG)?.[0] ?? "");

interface LineOpts {
  x: number;
  y: number;
  width: number;
  size: number;
  bold?: boolean;
  color?: string;
  /** "start" = right for Arabic text, left for English (the default). */
  align?: "start" | "left" | "right" | "center";
}

function runsOf(text: string, rtl: boolean): string[] {
  // A Latin run keeps "." and "," inside it (172.50), but not at its end: in
  // "… المضافة 15%." the full stop belongs to the sentence, so it goes left of "15%".
  const runs = (text.match(RUN) ?? []).flatMap((r) => {
    const m = /^(.+?)([.,:]+)$/.exec(r);
    return m && !isArabic(r) ? [m[1], ...m[2]] : [r];
  });
  return rtl ? runs.map((r) => MIRROR[r] ?? r) : runs;
}

function runFont(run: string, bold?: boolean): FontKey {
  return isArabic(run) ? (bold ? "arB" : "ar") : bold ? "laB" : "la";
}

function lineWidth(doc: Doc, runs: string[], size: number, bold?: boolean): number {
  doc.fontSize(size);
  return runs.reduce((w, r) => w + doc.font(runFont(r, bold)).widthOfString(r, isArabic(r) ? { features: ["rtla"] } : {}), 0);
}

/**
 * Draws ONE line (no wrapping). Too wide → a smaller size, down to 7 pt, then
 * the end is cut with "…". Returns the height used.
 */
export function drawLine(doc: Doc, text: string, o: LineOpts): number {
  const value = text.replace(/\s+/g, " ").trim();
  const rtl = isRtl(value);
  let size = o.size;
  let chars = Array.from(value);
  let runs = runsOf(value, rtl);
  while (lineWidth(doc, runs, size, o.bold) > o.width && size > 7) size -= 0.5;
  while (lineWidth(doc, runs, size, o.bold) > o.width && chars.length > 1) {
    chars = chars.slice(0, -1);
    runs = runsOf(`${chars.join("").trimEnd()}…`, rtl);
  }
  const total = lineWidth(doc, runs, size, o.bold);
  const align = o.align === undefined || o.align === "start" ? (rtl ? "right" : "left") : o.align;
  const left = align === "left" ? o.x : align === "right" ? o.x + o.width - total : o.x + (o.width - total) / 2;

  doc.fillColor(o.color ?? INK);
  // Left-to-right: runs in order from the left. Right-to-left: the first run at the RIGHT end.
  let pos = rtl ? left + total : left;
  for (const r of runs) {
    const w = doc.font(runFont(r, o.bold)).fontSize(size).widthOfString(r, isArabic(r) ? { features: ["rtla"] } : {});
    if (rtl) pos -= w;
    doc.text(r, pos, o.y, { lineBreak: false, ...(isArabic(r) && { features: ["rtla"] }) });
    if (!rtl) pos += w;
  }
  return size * 1.35;
}

// ── ZATCA QR (phase 1) ────────────────────────────────────────

/** TLV: for each field, 1 byte tag, 1 byte length, then the UTF-8 bytes. Base64 of all of it. */
export function zatcaQrText(inv: Pick<InvoiceDoc, "seller" | "issuedAt" | "totalHalalas" | "vatHalalas">): string {
  const fields = [inv.seller.name, inv.seller.vatNumber, inv.issuedAt.toISOString().replace(/\.\d{3}Z$/, "Z"), halalasToSar(inv.totalHalalas), halalasToSar(inv.vatHalalas)];
  const parts = fields.map((value, i) => {
    const bytes = Buffer.from(value, "utf8").subarray(0, 255);
    return Buffer.concat([Buffer.from([i + 1, bytes.length]), bytes]);
  });
  return Buffer.concat(parts).toString("base64");
}

function drawQr(doc: Doc, text: string, x: number, y: number, size: number) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  const cell = size / (modules.size + 2); // + a quiet zone of one cell each side
  doc.rect(x, y, size, size).fill("#ffffff");
  for (let r = 0; r < modules.size; r++) {
    for (let c = 0; c < modules.size; c++) {
      if (modules.data[r * modules.size + c]) doc.rect(x + (c + 1) * cell, y + (r + 1) * cell, cell, cell);
    }
  }
  doc.fill(INK);
}

// ── The page ──────────────────────────────────────────────────

const INK = "#1f2a2e";
const MUTED = "#5f6f73";
const BRAND = "#0c7a6a";
const LINE = "#d9e2e1";
const PANEL = "#f1f6f5";

const sar = (h: number) => `${halalasToSar(h)} SAR`;

/** "2026-12-24 16:30" in Saudi time. */
function saudiStamp(d: Date): string {
  const p = localDateParts(d);
  return `${p.date} ${minutesToTime(p.minutes)}`;
}

export async function renderInvoicePdf(inv: InvoiceDoc): Promise<Buffer> {
  const f = loadFonts();
  const doc: Doc = new PDFDocument({
    size: "A4",
    margin: 40,
    font: f.la as unknown as string, // never the built-in Helvetica (it has no Arabic)
    info: { Title: `${inv.number} – ${inv.seller.name}`, Author: inv.seller.name, Subject: "Simplified tax invoice", Creator: "Wakeel AI" },
  });
  for (const [k, buf] of Object.entries(f)) doc.registerFont(k, buf);

  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const L = 40;
  const W = doc.page.width - 80; // 515
  const R = L + W;
  let y = 40;

  // Header: seller on the left, the title in both languages on the right.
  doc.rect(0, 0, doc.page.width, 6).fill(BRAND);
  drawLine(doc, inv.seller.name, { x: L, y, width: W * 0.55, size: 18, bold: true, align: "left" });
  drawLine(doc, "فاتورة ضريبية مبسطة", { x: R - W * 0.42, y, width: W * 0.42, size: 16, bold: true, align: "right", color: BRAND });
  y += 26;
  drawLine(doc, [inv.seller.city, inv.seller.phone].filter(Boolean).join(" · "), { x: L, y, width: W * 0.55, size: 10, color: MUTED, align: "left" });
  drawLine(doc, "Simplified Tax Invoice", { x: R - W * 0.42, y, width: W * 0.42, size: 11, bold: true, align: "right", color: BRAND });
  y += 28;

  // Details: English label | value | Arabic label.
  const rows: [string, string, string][] = [
    ["Invoice No.", inv.number, "رقم الفاتورة"],
    ["Issue date", saudiStamp(inv.issuedAt), "تاريخ الإصدار"],
    ["Seller VAT No.", inv.seller.vatNumber, "الرقم الضريبي للبائع"],
    ["Customer", inv.customerName, "العميل"],
    ["Mobile", String(maskPhones(inv.customerPhone, "customerPhone")), "الجوال"],
    ["Booking", `${inv.bookingCode} · ${inv.appointment.date} ${inv.appointment.time}`, "الحجز"],
  ];
  const rowH = 20;
  doc.roundedRect(L, y, W, rows.length * rowH + 12, 6).fill(PANEL);
  y += 6;
  for (const [en, value, ar] of rows) {
    drawLine(doc, en, { x: L + 12, y: y + 4, width: 120, size: 9.5, color: MUTED, align: "left" });
    drawLine(doc, value, { x: L + 140, y: y + 3, width: W - 300, size: 10.5, bold: true, align: "center" });
    drawLine(doc, ar, { x: R - 152, y: y + 3, width: 140, size: 9.5, color: MUTED, align: "right" });
    y += rowH;
  }
  y += 24;

  // Lines table.
  const cols = [
    { en: "Description", ar: "الوصف", w: 0.36 },
    { en: "Qty", ar: "الكمية", w: 0.1 },
    { en: "Unit price", ar: "سعر الوحدة", w: 0.18 },
    { en: `VAT ${inv.vatRatePercent}%`, ar: "الضريبة", w: 0.16 },
    { en: "Total", ar: "الإجمالي", w: 0.2 },
  ];
  const xs: number[] = [];
  cols.reduce((x, c) => (xs.push(x), x + c.w * W), L);
  doc.rect(L, y, W, 34).fill(BRAND);
  cols.forEach((c, i) => {
    const cw = c.w * W - 12;
    const align = i === 0 ? "left" : "right";
    drawLine(doc, c.en, { x: xs[i] + 6, y: y + 4, width: cw, size: 9, bold: true, color: "#ffffff", align });
    drawLine(doc, c.ar, { x: xs[i] + 6, y: y + 18, width: cw, size: 9, color: "#ffffff", align });
  });
  y += 34;
  for (const line of inv.lines) {
    const cells = [line.description, String(line.quantity), sar(line.unitHalalas), sar(line.vatHalalas), sar(line.totalHalalas)];
    cells.forEach((v, i) => drawLine(doc, v, { x: xs[i] + 6, y: y + 8, width: cols[i].w * W - 12, size: 10, align: i === 0 ? "start" : "right" }));
    y += 28;
    doc.moveTo(L, y).lineTo(R, y).lineWidth(0.7).stroke(LINE);
  }
  y += 16;

  // Totals (right) and the QR code (left).
  const qrSize = 104;
  drawQr(doc, zatcaQrText(inv), L, y, qrSize);
  drawLine(doc, "Scan with a ZATCA app · امسح الرمز بتطبيق الزكاة والضريبة", { x: L, y: y + qrSize + 4, width: 230, size: 7.5, color: MUTED, align: "left" });

  const tx = L + W * 0.45;
  const tw = W * 0.55;
  const totals: [string, string, number, boolean][] = [
    ["Total excl. VAT", "الإجمالي غير شامل الضريبة", inv.netHalalas, false],
    [`VAT ${inv.vatRatePercent}%`, `ضريبة القيمة المضافة ${inv.vatRatePercent}%`, inv.vatHalalas, false],
    ["Total incl. VAT", "الإجمالي شامل الضريبة", inv.totalHalalas, true],
  ];
  for (const [en, ar, h, strong] of totals) {
    if (strong) doc.roundedRect(tx, y - 4, tw, 40, 6).fill(PANEL);
    drawLine(doc, en, { x: tx + 10, y, width: tw * 0.5, size: strong ? 10.5 : 9.5, bold: strong, color: strong ? INK : MUTED, align: "left" });
    drawLine(doc, ar, { x: tx + 10, y: y + 15, width: tw * 0.55, size: 9, color: MUTED, align: "left" });
    drawLine(doc, sar(h), { x: tx + tw * 0.5, y: y + 6, width: tw * 0.5 - 10, size: strong ? 13 : 11, bold: true, align: "right", color: strong ? BRAND : INK });
    y += 40;
  }

  // Footer.
  const fy = doc.page.height - 56;
  doc.moveTo(L, fy).lineTo(R, fy).lineWidth(0.7).stroke(LINE);
  drawLine(doc, `Prices are in Saudi riyals. VAT ${inv.vatRatePercent}% is included in the total. Issued by Wakeel AI for ${inv.seller.name}.`, { x: L, y: fy + 8, width: W, size: 8, color: MUTED, align: "left" });
  drawLine(doc, `الأسعار بالريال السعودي، والإجمالي شامل ضريبة القيمة المضافة ${inv.vatRatePercent}%.`, { x: L, y: fy + 22, width: W, size: 8, color: MUTED, align: "right" });

  doc.end();
  return finished;
}
