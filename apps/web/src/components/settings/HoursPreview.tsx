"use client";
/**
 * Live preview: the next 7 days (Saudi time) as a customer would hear them,
 * plus "check any date" (handy for Ramadan). It uses the SAME hoursOn() and
 * isOpenAt() functions the AI agent will use on Day 15, so what you see here is
 * what the agent will say.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { addDays, hoursOn, isOpenAt, localDateParts, type BusinessSettingsInput, type HoursForDate } from "@wakeel/shared";
import { useLocale } from "@/i18n/useLocale";
import { IconMoon } from "../icons";
import { Card } from "../ui";

type HoursSource = Pick<BusinessSettingsInput, "weeklyHours" | "specialPeriods">;

export function HoursPreview({ settings }: { settings: HoursSource }) {
  const { t } = useTranslation();
  const { lang } = useLocale();
  const today = useMemo(() => localDateParts(new Date()).date, []);
  const [checkDate, setCheckDate] = useState("");

  // The form may be half-edited (an empty time box…): never let the preview crash the page.
  const safe = <T,>(fn: () => T, fallback: T) => {
    try {
      return fn();
    } catch {
      return fallback;
    }
  };
  const openNow = safe(() => isOpenAt(settings), false);
  const week = safe(() => Array.from({ length: 7 }, (_, i) => hoursOn(settings, addDays(today, i))), [] as HoursForDate[]);
  const checked = checkDate ? safe(() => hoursOn(settings, checkDate), null) : null;

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{t("settings.preview.title")}</h2>
          <p className="mt-0.5 text-xs text-muted">{t("settings.preview.subtitle")}</p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${
            openNow ? "bg-brand-50 text-brand-700 ring-brand-200 dark:bg-brand-950 dark:text-brand-300 dark:ring-brand-800" : "bg-surface-2 text-muted ring-line"
          }`}
        >
          <span className={`h-2 w-2 rounded-full ${openNow ? "bg-brand-500" : "bg-muted/50"}`} />
          {t(openNow ? "settings.preview.openNow" : "settings.preview.closedNow")}
        </span>
      </div>

      <ul className="mt-4 space-y-1.5">
        {week.map((h) => <DayRow key={h.date} h={h} isToday={h.date === today} lang={lang} />)}
      </ul>

      <div className="mt-5 border-t border-line pt-4">
        <label className="block text-xs font-medium text-muted">
          {t("settings.preview.check")}
          <input
            type="date"
            dir="ltr"
            value={checkDate}
            onChange={(e) => setCheckDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm text-ink outline-none focus:border-brand-500 rtl:text-right"
          />
        </label>
        {checked && <ul className="mt-2"><DayRow h={checked} isToday={false} lang={lang} /></ul>}
      </div>
    </Card>
  );
}

function DayRow({ h, isToday, lang }: { h: HoursForDate; isToday: boolean; lang: string }) {
  const { t } = useTranslation();
  // Gregorian AND Hijri dates: in Saudi Arabia both are in daily use.
  // "-u-nu-latn" keeps digits as 0–9 in Arabic too (common in Saudi apps).
  const at = new Date(`${h.date}T12:00:00Z`);
  const greg = new Intl.DateTimeFormat(lang === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(at);
  const hijri = new Intl.DateTimeFormat(lang === "ar" ? "ar-SA-u-ca-islamic-umalqura-nu-latn" : "en-u-ca-islamic-umalqura", { timeZone: "UTC", day: "numeric", month: "long" }).format(at);
  const label = h.period ? (h.period.kind === "custom" ? h.period.label : t(`settings.kinds.${h.period.kind}`)) : null;

  return (
    <li className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${isToday ? "bg-brand-50/70 ring-1 ring-brand-200 dark:bg-brand-950/60 dark:ring-brand-900" : "bg-surface-2/60"}`}>
      <div className="min-w-0">
        <p className="font-medium">
          {isToday && <span className="me-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300">{t("settings.preview.today")}</span>}
          {greg}
        </p>
        <p className="truncate text-[11px] text-muted">
          {hijri}
          {label && (
            <span className="ms-1.5 inline-flex items-center gap-0.5 font-semibold text-gold-600 dark:text-gold-300">
              <IconMoon width={11} height={11} /> {label}
            </span>
          )}
        </p>
      </div>
      <p dir="ltr" className="shrink-0 text-end text-xs font-medium">
        {h.open && h.shifts.length ? h.shifts.map((s) => `${s.from}–${s.to}`).join(", ") : <span className="text-muted">{t("settings.preview.closed")}</span>}
      </p>
    </li>
  );
}
