/**
 * Day 7: turn an uploaded file into plain text the AI can read later.
 *
 *   PDF  → unpdf (Mozilla's pdf.js, packaged to run on servers/serverless)
 *   DOCX → mammoth (reads the Word XML, gives the raw text)
 *   TXT  → decode the bytes (UTF-8, or the old Windows Arabic code page)
 *
 * We keep PDF text PER PAGE. On Day 9 the agent will cite its source as
 * "clinic-guide.pdf, page 2", so the page number must survive from here.
 *
 * ── The Arabic PDF problem ──────────────────────────────────────────────
 * A PDF doesn't store sentences; it stores glyphs ("draw this shape at
 * x,y"). Arabic is drawn right-to-left, and each letter is stored in its
 * joined SHAPE (start/middle/end form). A naive extractor reads the glyphs
 * left-to-right, so Arabic comes out reversed and in odd characters:
 *     "ﺔﻘﻴﻗد 45 ﻲﻟاﻮﺣ"   instead of   "حوالي 45 دقيقة"
 * Fix, line by line:
 *   1. Group the text pieces into lines (same y position).
 *   2. If a line is mostly Arabic: sort pieces by x, then read them from
 *      RIGHT to LEFT, but keep numbers and English words left-to-right.
 *   3. NFKC normalisation turns the joined shapes back into normal letters
 *      (U+FEE4 "ﻤ" → U+0645 "م"), so search and the AI see real words.
 */
import mammoth from "mammoth";
import { getDocumentProxy } from "unpdf";
import { AppError } from "../lib/errors.js";

import type { DocKind } from "@wakeel/shared";
export type { DocKind };
export interface ExtractedPage {
  page: number; // 1-based; TXT/DOCX are one "page"
  text: string;
}

export const MAX_PAGES = 300;
export const MAX_TEXT_CHARS = 400_000; // ~ a 200-page book; keeps one record well under MongoDB's 16 MB

// ── File type from the BYTES (never trust the name) ───────────────────

export function detectDocKind(bytes: Buffer, fileName: string): DocKind | null {
  if (bytes.length >= 5 && bytes.toString("latin1", 0, 5) === "%PDF-") return "pdf";
  // DOCX is a ZIP file ("PK\3\4") that contains word/document.xml.
  if (bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return bytes.includes("word/document.xml") ? "docx" : null;
  }
  // Text has no magic number: accept .txt/.md names whose bytes contain no NUL (binary files do).
  if (/\.(txt|md)$/i.test(fileName) && !bytes.includes(0)) return "txt";
  return null;
}

// ── Text helpers ──────────────────────────────────────────────────────

const RTL_CHAR = /[֐-ࣿיִ-﷿ﹰ-﻿]/g; // Hebrew + Arabic (+ presentation forms)
const LTR_CHAR = /[A-Za-z0-9À-ɏ]/g;
const count = (s: string, re: RegExp) => s.match(re)?.length ?? 0;

/** Tidy text: real letters (NFKC), no stray control chars, single spaces, max one blank line. */
export function cleanText(s: string): string {
  return s
    .normalize("NFKC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F​﻿]/g, "")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ── PDF ───────────────────────────────────────────────────────────────

interface Piece {
  str: string;
  x: number;
  w: number;
  y: number;
  dir: string;
  eol: boolean;
}

const MIRROR: Record<string, string> = { "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<", "«": "»", "»": "«" };

/** Put one visual line of pieces into READING order. */
function lineToText(pieces: Piece[]): string {
  const joined = pieces.map((p) => p.str).join("");
  if (count(joined, RTL_CHAR) <= count(joined, LTR_CHAR)) return joined; // LTR line: stream order is fine

  // Marks drawn as SEPARATE pieces (tanween "ً", shadda…) float a few points off
  // the line, and their position can't reliably tell which letter they belong
  // to. Unvocalised Arabic is the normal way to write (and what search uses),
  // so we drop them: "صباحًا" → "صباحا". Marks inside a word piece are kept.
  const isFloatingMark = (str: string) => /[ً-ٰٟ]/.test(str) && /^[\sً-ٰٟ]+$/.test(str);
  // Some PDFs also draw a zero-width "space" inside a word: not a real gap.
  const letters = pieces.filter((p) => !isFloatingMark(p.str) && !(p.str.trim() === "" && p.w < 0.5));

  // RTL line: right-to-left by position…
  // A piece of plain number groups ("0123 555 011") is stored in visual order:
  // in Arabic text each group is its own run, so the groups are put back in
  // reading order ("011 555 0123").
  const units = [...letters]
    .sort((a, b) => b.x - a.x)
    .map((p) => (/^\d+(\s+\d+)+$/.test(p.str.trim()) ? p.str.split(/(\s+)/).reverse().join("") : p.str));
  // …but a run of numbers/English inside it must still read left-to-right,
  // e.g. "300" or "SAR 45" → reverse those runs back.
  const isLtr = (s: string) => count(s, LTR_CHAR) > 0 && count(s, RTL_CHAR) === 0;
  const isNeutral = (s: string) => count(s, LTR_CHAR) === 0 && count(s, RTL_CHAR) === 0;
  // A space only joins two LTR pieces when a Latin word is involved ("STC Pay",
  // "SAR 45"). Between two plain numbers it doesn't: in Arabic text each number
  // is its own run (Unicode bidi rule N1), so "011 555 0123" must not flip.
  const hasLatin = (s: string) => /[A-Za-zÀ-ɏ]/.test(s);
  const out: string[] = [];
  for (let i = 0; i < units.length; ) {
    if (!isLtr(units[i])) {
      // Brackets in right-to-left text are drawn mirrored: the "(" that opens
      // "(20 قشرة)" is drawn as ")". Swap them back.
      out.push(units[i++].replace(/[()[\]{}<>«»]/g, (c) => MIRROR[c] ?? c));
      continue;
    }
    let j = i; // extend the run over LTR pieces and the spaces BETWEEN them
    while (
      j + 1 < units.length &&
      (isLtr(units[j + 1]) || (isNeutral(units[j + 1]) && j + 2 < units.length && isLtr(units[j + 2]) && (hasLatin(units[j]) || hasLatin(units[j + 2]))))
    )
      j++;
    out.push(...units.slice(i, j + 1).reverse());
    i = j + 1;
  }
  return out.join("");
}

async function extractPdf(bytes: Buffer): Promise<ExtractedPage[]> {
  let pdf;
  try {
    pdf = await getDocumentProxy(new Uint8Array(bytes));
  } catch (err) {
    const encrypted = (err as Error)?.name === "PasswordException";
    throw new AppError(422, encrypted ? "pdf_encrypted" : "unreadable_file", encrypted ? "This PDF is password-protected" : "This PDF could not be read");
  }
  if (pdf.numPages > MAX_PAGES) throw new AppError(422, "too_many_pages", `PDFs can have at most ${MAX_PAGES} pages`, { max: MAX_PAGES });

  const pages: ExtractedPage[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    const lines: Piece[][] = [];
    let current: Piece[] = [];
    let lineY: number | null = null; // baseline of the current line
    for (const item of content.items) {
      if (!("str" in item)) continue;
      const piece: Piece = { str: item.str, x: item.transform[4], w: item.width, y: item.transform[5], dir: item.dir, eol: item.hasEOL };
      // Arabic marks (tanween "ً", shadda…) are drawn a few points above or below
      // the letters. A piece made only of marks never starts a new line.
      const onlyMarks = /^[\sً-ٰٟ]+$/.test(piece.str);
      // New line when the baseline moves by more than half the font height …
      const tolerance = Math.max(2, item.height * 0.5);
      if (lineY !== null && !onlyMarks && Math.abs(piece.y - lineY) > tolerance && current.length) {
        lines.push(current);
        current = [];
        lineY = null;
      }
      if (piece.str) current.push(piece);
      if (lineY === null && piece.str && !onlyMarks) lineY = piece.y;
      // … or when pdf.js says the line ends here.
      if (piece.eol && current.length) {
        lines.push(current);
        current = [];
        lineY = null;
      }
    }
    if (current.length) lines.push(current);
    pages.push({ page: n, text: cleanText(lines.map(lineToText).join("\n")) });
    page.cleanup();
  }
  await pdf.cleanup();
  return pages;
}

// ── DOCX / TXT ────────────────────────────────────────────────────────

async function extractDocx(bytes: Buffer): Promise<ExtractedPage[]> {
  try {
    const { value } = await mammoth.extractRawText({ buffer: bytes });
    return [{ page: 1, text: cleanText(value) }];
  } catch {
    throw new AppError(422, "unreadable_file", "This Word file could not be read");
  }
}

/**
 * Most files are UTF-8. Older Arabic Windows files use code page 1256;
 * if the bytes are not valid UTF-8 we try that instead of showing "Ù…Ø±Ø­Ø¨Ø§".
 */
export function decodeText(bytes: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1256").decode(bytes);
  }
}

// ── Entry point ───────────────────────────────────────────────────────

export async function extractText(bytes: Buffer, kind: DocKind): Promise<{ pages: ExtractedPage[]; charCount: number; truncated: boolean }> {
  const pages = kind === "pdf" ? await extractPdf(bytes) : kind === "docx" ? await extractDocx(bytes) : [{ page: 1, text: cleanText(decodeText(bytes)) }];

  // Cap the total size: keep whole pages until the budget runs out.
  let budget = MAX_TEXT_CHARS;
  let truncated = false;
  const kept: ExtractedPage[] = [];
  for (const p of pages) {
    if (budget <= 0) {
      truncated = true;
      break;
    }
    const text = p.text.length > budget ? p.text.slice(0, budget) : p.text;
    if (text.length < p.text.length) truncated = true;
    kept.push({ page: p.page, text });
    budget -= text.length;
  }
  return { pages: kept, charCount: kept.reduce((n, p) => n + p.text.length, 0), truncated };
}
