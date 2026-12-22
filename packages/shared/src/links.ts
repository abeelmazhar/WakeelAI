/**
 * Day 17: links in the agent's replies. No zod here: the widget imports this
 * file alone (@wakeel/shared/links), to stay small.
 *
 * Only ONE kind of link becomes clickable: an invoice link on OUR OWN site
 * (<the dashboard's address>/api/i/<24-character token>). Any other URL stays
 * plain text. A document or a customer could put a phishing link in front of
 * the model, and the model could repeat it; a clickable link in a trusted
 * chat window is exactly what such an attack wants.
 */
const INVOICE_LINK = /(https?:\/\/[^\s/]+\/api\/i\/[A-Za-z0-9_-]{24})/;

export interface TextPart {
  text: string;
  /** Set when this part is an invoice link to open. */
  href?: string;
}

/** Splits a reply into text and invoice links on `origin` (e.g. "https://app.wakeel.sa"). */
export function splitInvoiceLinks(text: string, origin: string): TextPart[] {
  return text
    .split(INVOICE_LINK)
    .filter(Boolean)
    .map((part) => {
      if (!INVOICE_LINK.test(part)) return { text: part };
      try {
        return new URL(part).origin === origin ? { text: part, href: part } : { text: part };
      } catch {
        return { text: part };
      }
    });
}
