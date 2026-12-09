/**
 * Day 8: cut a document's text into CHUNKS before embedding it.
 *
 * Why not embed the whole document as one vector?
 *  - One vector for 6 pages is a blurry average of everything: a question about
 *    implant prices would match "the clinic guide" but not the exact line.
 *  - The agent (Day 10) can only put a few thousand characters into the prompt.
 *    It needs the 3–5 most useful PIECES, not whole files.
 *  - Citations: a chunk belongs to one page, so the answer can say "page 2".
 *
 * Chunk size is a trade-off:
 *  - too small (one line)  → a price without the name of the treatment
 *  - too big (a full page) → several topics mixed in one vector
 * We started (Day 8) at ~1,000 characters, a common default. Day 9 measured
 * search on the dental sample: at 1,000 the list of dentists shared a chunk
 * with the address and hours, and "Which dentist does root canals?" did not
 * find it in the top 3. At 500 (≈ 80 words, one or two sections) all 8
 * document questions found the right chunk FIRST. Smaller chunks = sharper
 * vectors; the agent (Day 10) reads the top 5, so it still gets enough context.
 *
 * OVERLAP: the next chunk starts with the last ~150 characters of the previous
 * one, so a sentence near a border is never cut off from its context.
 *
 * We never split inside a sentence when we can avoid it: lines first, then
 * sentences, then (for a very long sentence only) words.
 */
import type { DocumentPage } from "@wakeel/shared";

export const CHUNK_SIZE = 500; // characters
export const CHUNK_OVERLAP = 75; // characters (15%)
/**
 * Saved on each indexed document. If the chunk size changes, documents chunked
 * the old way show as "not searchable yet" and the dashboard re-indexes them.
 */
export const CHUNKING = `${CHUNK_SIZE}/${CHUNK_OVERLAP}`;

export interface TextChunk {
  index: number; // 0-based, across the whole document
  page: number; // chunks never cross a page border (for citations)
  text: string;
}

/**
 * PDFs break a paragraph into lines at the page edge ("…Cosmetic" / "treatments
 * such as…"). Join such wrapped lines back into one paragraph: a line is
 * "wrapped" when it is nearly as long as the longest line on the page and does
 * not end a sentence. Short lines (headings, list items) stay separate.
 */
function paragraphs(text: string): string[] {
  const lines = text.split("\n").map((l) => l.trim());
  const longest = Math.max(0, ...lines.map((l) => l.length));
  const out: string[] = [];
  let open = false; // the last paragraph continues on the next line
  for (const line of lines) {
    if (!line) {
      open = false;
      continue;
    }
    if (open) out[out.length - 1] += ` ${line}`;
    else out.push(line);
    open = longest >= 60 && line.length >= longest * 0.75 && !/[.!?؟:۔।]$/.test(line);
  }
  return out;
}

/** Split text into units that are never cut in the middle: paragraphs → sentences → words. */
function units(text: string, max: number): string[] {
  const out: string[] = [];
  for (const line of paragraphs(text)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.length <= max) {
      out.push(trimmed);
      continue;
    }
    // A long paragraph: split after . ! ? and the Arabic question mark ؟ (and ۔ ।).
    for (const sentence of trimmed.split(/(?<=[.!?؟۔।])\s+/)) {
      if (sentence.length <= max) {
        out.push(sentence);
        continue;
      }
      // A single sentence longer than a chunk (rare: tables, lists without dots): by words.
      let piece = "";
      for (const word of sentence.split(/\s+/)) {
        if (piece && piece.length + 1 + word.length > max) {
          out.push(piece);
          piece = "";
        }
        piece = piece ? `${piece} ${word}` : word.slice(0, max);
      }
      if (piece) out.push(piece);
    }
  }
  return out;
}

/**
 * Greedy packing: add units to the current chunk until the next one would
 * make it too big; then start a new chunk that repeats the last units of the
 * previous one (up to `overlap` characters).
 */
export function chunkPages(pages: DocumentPage[], size = CHUNK_SIZE, overlap = CHUNK_OVERLAP): TextChunk[] {
  const chunks: TextChunk[] = [];
  for (const { page, text } of pages) {
    const parts = units(text, size);
    let current: string[] = [];
    let length = 0;
    let fresh = 0; // units in `current` that are NOT overlap from the previous chunk

    const flush = (final = false) => {
      if (fresh === 0) return; // only overlap left: nothing new to say
      // A heading at the END of a chunk belongs to the text after it: move it over.
      const isHeading = (s: string) => s.length < 50 && !/[.!?؟:،,۔।]$/.test(s);
      const heading = !final && fresh > 1 && isHeading(current[current.length - 1]) ? current.pop()! : null;
      chunks.push({ index: chunks.length, page, text: current.join("\n") });
      // Carry the tail of this chunk into the next one.
      const tail: string[] = [];
      let tailLength = 0;
      for (let i = current.length - 1; i > 0; i--) {
        if (tailLength + current[i].length + 1 > overlap) break;
        tail.unshift(current[i]);
        tailLength += current[i].length + 1;
      }
      if (heading) tail.push(heading);
      current = tail;
      length = tail.reduce((n, s) => n + s.length + 1, 0);
      fresh = heading ? 1 : 0;
    };

    for (const part of parts) {
      if (length > 0 && length + part.length + 1 > size) flush();
      // The overlap tail plus a big unit could still be too long: drop the tail.
      if (length > 0 && length + part.length + 1 > size) {
        current = [];
        length = 0;
      }
      current.push(part);
      length += part.length + (current.length > 1 ? 1 : 0);
      fresh++;
    }
    flush(true);
  }
  return chunks;
}

/**
 * What we actually send to the embedding model: the chunk plus a small header
 * ("contextual chunk header"). A chunk that only says "Ceramic braces: 12,000
 * SAR" embeds better when the vector also knows it comes from the clinic's
 * price guide. The header is NOT stored in the chunk text.
 */
export function textForEmbedding(sourceName: string, page: number | null, text: string): string {
  return `${sourceName}${page ? ` (page ${page})` : ""}\n\n${text}`;
}
