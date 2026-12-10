/**
 * Root layout for every page. Day 5: it lives in app/[lang]/ so the URL's
 * first part (/en or /ar) is the language for the whole page.
 *
 *   /ar/dashboard  →  params.lang = "ar"  →  <html lang="ar" dir="rtl">
 *
 * dir="rtl" is the ONE switch that flips the layout: flex rows, grids, text
 * alignment and every `ms-*`, `ps-*`, `start-*` class follow it automatically.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Geist, Geist_Mono, IBM_Plex_Sans_Arabic } from "next/font/google";
import { dirOf, isLocale, LOCALES } from "@/i18n/config";
import { getT } from "@/i18n/i18n";
import { I18nProvider } from "@/i18n/I18nProvider";
import { QueryProvider } from "@/lib/QueryProvider";
import "../globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// Arabic letters (Geist has none). In Arabic pages it becomes the main font (globals.css).
const arabic = IBM_Plex_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic"],
  weight: ["400", "600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Build both languages ahead of time: /en/... and /ar/... are static pages.
export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = getT(lang);
  return {
    title: t("meta.title"),
    description: t("meta.description"),
    // Tells search engines the same page exists in the other language.
    alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, `/${l}`])) },
  };
}

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound(); // /fr/... → 404

  return (
    <html
      lang={lang}
      dir={dirOf(lang)}
      className={`${geistSans.variable} ${geistMono.variable} ${arabic.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-bg font-sans text-ink">
        <I18nProvider lang={lang}>
          <QueryProvider>{children}</QueryProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
