"use client";
/**
 * Small helper for client components:
 *   const { lang, dir, href } = useLocale();
 *   <Link href={href("/register")}>  →  "/ar/register" when the page is Arabic
 */
import { useTranslation } from "react-i18next";
import { dirOf, isLocale, localePath, DEFAULT_LOCALE, type Locale } from "./config";

export function useLocale() {
  const { i18n } = useTranslation();
  const lang: Locale = isLocale(i18n.language) ? i18n.language : DEFAULT_LOCALE;
  return { lang, dir: dirOf(lang), href: (path: string) => localePath(lang, path) };
}
