/**
 * Day 5: the languages the dashboard speaks.
 *
 * The language lives in the URL (/en/dashboard, /ar/dashboard), so:
 *  - the SERVER knows the language before it renders anything → it can send
 *    <html lang="ar" dir="rtl"> straight away (no flash of the wrong layout),
 *  - a link can be shared in either language,
 *  - the last choice is also remembered in a cookie (wakeel_lang) so "/"
 *    sends you back to the language you used last time (see proxy.ts).
 *
 * This file has no React and no i18next in it, so the proxy (which runs before
 * every page) can import it and stay tiny.
 */
export const LOCALES = ["en", "ar"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "wakeel_lang";

export const isLocale = (value: unknown): value is Locale => LOCALES.includes(value as Locale);

/** Arabic is written right-to-left; this one value flips the whole layout. */
export const dirOf = (locale: Locale): "rtl" | "ltr" => (locale === "ar" ? "rtl" : "ltr");

/** Each language's name, written in that language (so anyone can find their own). */
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", ar: "العربية" };

/**
 * Pick a language for a visitor with no /en or /ar in the URL:
 *   1. the cookie from their last visit, else
 *   2. the browser's Accept-Language header ("ar-SA,ar;q=0.9,en;q=0.8"), else
 *   3. English.
 */
export function pickLocale(cookie: string | undefined, acceptLanguage: string | null): Locale {
  if (isLocale(cookie)) return cookie;
  const preferred = (acceptLanguage ?? "")
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      return { lang: tag.slice(0, 2).toLowerCase(), q: q ? Number(q) : 1 };
    })
    .sort((a, b) => b.q - a.q)
    .find((p) => isLocale(p.lang));
  return (preferred?.lang as Locale | undefined) ?? DEFAULT_LOCALE;
}

/** "/dashboard" → "/ar/dashboard" */
export const localePath = (locale: Locale, path = "/") => `/${locale}${path === "/" ? "" : path}`;
