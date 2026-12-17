/** Day 15: small formatters for the Bookings page, in the page's language. */
import { useTranslation } from "react-i18next";

// Gregorian calendar and digits 0–9 in Arabic too ("ar-SA" alone would use the Hijri calendar).
const locale = (lang: string) => (lang === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB");

/** 15000 → "SAR 150.00" / "‏150.00 ر.س.‏" */
export function formatPrice(halalas: number, lang: string): string {
  return new Intl.NumberFormat(locale(lang), { style: "currency", currency: "SAR", minimumFractionDigits: halalas % 100 ? 2 : 0 }).format(halalas / 100);
}

/** "2026-12-20" → "Sunday 20 December" (the booking's date is already a Saudi date). */
export function formatDay(date: string, lang: string): string {
  return new Intl.DateTimeFormat(locale(lang), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

/** "16:30" → "4:30 PM" / "4:30 م" */
export function formatTime(time: string, lang: string): string {
  return new Intl.DateTimeFormat(locale(lang), { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "UTC" }).format(new Date(`2000-01-01T${time}:00Z`));
}

/** 90 → "1 h 30 min" / "ساعة و30 دقيقة" */
export function useDuration() {
  const { t } = useTranslation();
  return (m: number) => {
    const h = Math.floor(m / 60);
    const min = m % 60;
    if (!h) return t("bookings.duration.min", { count: min });
    return min ? t("bookings.duration.hMin", { h, min }) : t("bookings.duration.h", { count: h });
  };
}
