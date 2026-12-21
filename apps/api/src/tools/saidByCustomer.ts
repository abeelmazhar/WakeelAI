/**
 * Day 16: "did the CUSTOMER really write this?"
 *
 * Seen in the Day 16 test: asked to "book a cleaning at 18:00" with no name or
 * number, the model sometimes INVENTED both and booked. The input was valid
 * (a well-formed name and mobile), so zod had nothing to refuse. The only way
 * to know is to look for the details in what the customer typed.
 */

/** Same letters whatever the keyboard: Arabic digits → 0-9, no accents/diacritics, lower case. */
const plain = (s: string) =>
  s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/** `phone` is normalised (+966551234567); the customer may have typed 055 123 4567. The last 8 digits are the same. */
export const wrotePhone = (customerText: string, phone: string): boolean => plain(customerText).replace(/[\s\-().]/g, "").includes(phone.slice(-8));

const words = (s: string) => plain(s).match(/\p{L}{2,}/gu) ?? [];

/**
 * At least one word of the name appears in the customer's messages. A name
 * written in the other alphabet ("خالد" → "Khalid") can't be compared, so it
 * is accepted: the phone check above still has to pass.
 */
export function wroteName(customerText: string, name: string): boolean {
  const typed = new Set(words(customerText));
  if (words(name).some((w) => typed.has(w))) return true;
  const arabic = /\p{Script=Arabic}/u;
  return arabic.test(customerText) && !arabic.test(name);
}
