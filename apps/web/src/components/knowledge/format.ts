/** Day 7: small formatters for the knowledge pages (sizes, dates), in the page's language. */
const locale = (lang: string) => (lang === "ar" ? "ar-SA-u-nu-latn" : "en-GB"); // Arabic text, digits 0–9

export function formatBytes(bytes: number, lang: string): string {
  const [value, unit] = bytes >= 1024 * 1024 ? [bytes / (1024 * 1024), "megabyte"] : [Math.max(1, Math.round(bytes / 1024)), "kilobyte"];
  return new Intl.NumberFormat(locale(lang), { style: "unit", unit, unitDisplay: "short", maximumFractionDigits: 1 }).format(value);
}

export function formatDate(iso: string, lang: string): string {
  return new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}
