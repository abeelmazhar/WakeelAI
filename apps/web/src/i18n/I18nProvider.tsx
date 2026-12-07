"use client";
/**
 * Gives every client component below it the right language:
 *   const { t } = useTranslation();  →  t("auth.login.title")
 *
 * The language comes from the URL (/ar/...) through the [lang] layout.
 * When you switch language, `lang` changes and we make a new instance for it.
 */
import { useMemo, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { createI18n } from "./i18n";
import type { Locale } from "./config";

export function I18nProvider({ lang, children }: { lang: Locale; children: ReactNode }) {
  const i18n = useMemo(() => createI18n(lang), [lang]);
  return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
}
