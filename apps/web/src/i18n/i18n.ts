/**
 * Creates an i18next instance for ONE language.
 *
 * initAsync: false → i18next is ready immediately (all texts are bundled,
 * nothing is downloaded), so the very first render is already translated.
 * That matters for server rendering: the HTML the server sends and the first
 * render in the browser must match exactly ("hydration"), or React complains.
 *
 * Used by BOTH sides:
 *  - server components: getT(lang) below
 *  - client components: <I18nProvider> (I18nProvider.tsx)
 */
import { createInstance, type i18n as I18n } from "i18next";
import { initReactI18next } from "react-i18next";
import { ar } from "./locales/ar";
import { en } from "./locales/en";
import type { Locale } from "./config";

export const resources = { en: { translation: en }, ar: { translation: ar } } as const;

export function createI18n(lang: Locale): I18n {
  const instance = createInstance();
  void instance.use(initReactI18next).init({
    lng: lang,
    fallbackLng: "en", // a key missing in Arabic shows English, never a raw key
    resources,
    initAsync: false,
    interpolation: { escapeValue: false }, // React already escapes text
    returnNull: false,
  });
  return instance;
}

// One instance per language on the server, reused by every request (texts never change).
const serverInstances = new Map<Locale, I18n>();

/** For server components: const t = getT(lang); t("home.badge") */
export function getT(lang: Locale) {
  let instance = serverInstances.get(lang);
  if (!instance) serverInstances.set(lang, (instance = createI18n(lang)));
  return instance.getFixedT(lang);
}
