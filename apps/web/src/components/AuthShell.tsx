"use client";
/**
 * Layout for the login and register pages: a dark brand panel + the form.
 * In Arabic the two columns swap sides by themselves: CSS grid follows
 * dir="rtl", so the brand panel ends up on the RIGHT with no extra code.
 */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useLocale } from "@/i18n/useLocale";
import { IconBot, IconGlobe, IconShield } from "./icons";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { Logo } from "./ui";

const POINTS = [
  { key: "lang", icon: IconGlobe },
  { key: "act", icon: IconBot },
  { key: "private", icon: IconShield },
] as const;

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  const { t } = useTranslation();
  const { href } = useLocale();
  return (
    <main className="grid flex-1 lg:grid-cols-[1.05fr_1fr]">
      <aside className="bg-star-pattern relative hidden flex-col justify-between overflow-hidden p-12 text-white lg:flex">
        <div className="pointer-events-none absolute -start-24 -top-24 h-96 w-96 rounded-full bg-brand-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 end-0 h-96 w-96 rounded-full bg-gold-400/15 blur-3xl" />
        <div className="relative"><Logo dark href={href("/")} /></div>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-bold leading-tight tracking-tight">
            {t("auth.panelTitle")} <span className="text-gold-300" dir="ltr">24/7</span>.
          </h2>
          <ul className="mt-8 space-y-5">
            {POINTS.map(({ key, icon: I }) => (
              <li key={key} className="flex gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-brand-300 ring-1 ring-white/10"><I /></span>
                <div>
                  <p className="font-semibold">{t(`auth.points.${key}.title`)}</p>
                  <p className="text-sm text-white/65">{t(`auth.points.${key}.text`)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/45">{t("auth.footerNote")}</p>
      </aside>

      <div className="bg-aurora relative flex items-center justify-center p-6 sm:p-10">
        <LanguageSwitcher className="absolute end-5 top-5" />
        <div className="animate-rise w-full max-w-sm">
          <div className="mb-8 lg:hidden"><Logo href={href("/")} /></div>
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mb-7 mt-2 text-sm text-muted">{subtitle}</p>
          {children}
          <p className="mt-6 text-center text-sm text-muted">{footer}</p>
        </div>
      </div>
    </main>
  );
}
