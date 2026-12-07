"use client";
/**
 * The EN ⇄ عربي button. It's just a link to the SAME page in the other
 * language: /en/dashboard ⇄ /ar/dashboard. The proxy then remembers the
 * choice in the wakeel_lang cookie.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslation } from "react-i18next";
import { LOCALE_NAMES, localePath, type Locale } from "@/i18n/config";
import { useLocale } from "@/i18n/useLocale";
import { IconGlobe } from "./icons";

export function LanguageSwitcher({ dark = false, className = "" }: { dark?: boolean; className?: string }) {
  const { t } = useTranslation();
  const { lang } = useLocale();
  const pathname = usePathname();
  const other: Locale = lang === "ar" ? "en" : "ar";
  const rest = pathname.replace(/^\/(en|ar)(?=\/|$)/, "") || "/";

  return (
    <Link
      href={localePath(other, rest)}
      hrefLang={other}
      lang={other}
      title={t("common.language")}
      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition ${
        dark ? "text-white/75 ring-1 ring-white/15 hover:bg-white/10 hover:text-white" : "border border-line bg-surface text-ink hover:bg-surface-2"
      } ${className}`}
    >
      <IconGlobe width={16} height={16} />
      <span className={other === "ar" ? "[font-family:var(--font-arabic)]" : ""}>{LOCALE_NAMES[other]}</span>
    </Link>
  );
}
