/**
 * Public home page. A SERVER component: it's rendered to HTML ahead of time
 * for /en and /ar, so it uses getT(lang) instead of the useTranslation hook
 * (hooks only run in client components).
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiStatus } from "@/components/ApiStatus";
import { IconArrow, IconCalendar, IconChat, IconHand, IconReceipt, IconSparkle } from "@/components/icons";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { buttonClass, Logo } from "@/components/ui";
import { isLocale, localePath } from "@/i18n/config";
import { getT } from "@/i18n/i18n";

const features = [
  { key: "docs", icon: IconChat },
  { key: "bookings", icon: IconCalendar },
  { key: "invoices", icon: IconReceipt },
  { key: "human", icon: IconHand },
] as const;

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getT(lang);
  const href = (path: string) => localePath(lang, path);

  return (
    <div className="bg-aurora relative flex flex-1 flex-col">
      <div className="bg-grid pointer-events-none absolute inset-0" />

      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-6 py-5">
        <Logo href={href("/")} />
        <nav className="flex items-center gap-2">
          <LanguageSwitcher />
          <Link href={href("/login")} className={buttonClass("ghost", "hidden sm:inline-flex")}>{t("common.login")}</Link>
          <Link href={href("/register")} className={buttonClass("primary")}>{t("common.getStarted")}</Link>
        </nav>
      </header>

      <main className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col items-center px-6 pb-20 pt-14 text-center">
        <span className="animate-rise inline-flex items-center gap-2 rounded-full border border-gold-300/60 bg-gold-100/70 px-3.5 py-1 text-xs font-semibold text-gold-600 dark:bg-gold-400/10 dark:text-gold-300">
          <IconSparkle width={14} height={14} /> {t("home.badge")}
        </span>

        <h1 className="animate-rise mt-6 max-w-3xl text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
          {t("home.titleTop")}<br /> <span className="text-gradient">{t("home.titleHighlight")}</span>
        </h1>
        <p className="animate-rise mt-5 max-w-xl text-lg text-muted">{t("home.subtitle")}</p>

        <div className="animate-rise mt-8 flex flex-wrap justify-center gap-3">
          <Link href={href("/register")} className={buttonClass("primary", "px-6 py-3 text-base")}>
            {t("home.ctaRegister")} <IconArrow width={16} height={16} />
          </Link>
          <Link href={href("/login")} className={buttonClass("secondary", "px-6 py-3 text-base")}>{t("common.login")}</Link>
        </div>

        <div className="mt-16 grid w-full gap-4 text-start sm:grid-cols-2 lg:grid-cols-4">
          {features.map(({ key, icon: I }) => (
            <div key={key} className="group rounded-2xl border border-line bg-surface/80 p-5 backdrop-blur transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg hover:shadow-brand-900/5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100 transition group-hover:bg-brand-600 group-hover:text-white dark:bg-brand-950 dark:text-brand-300 dark:ring-brand-900">
                <I />
              </span>
              <h3 className="mt-4 font-semibold">{t(`home.features.${key}.title`)}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{t(`home.features.${key}.text`)}</p>
            </div>
          ))}
        </div>

        <div className="mt-14 w-full max-w-md">
          <ApiStatus />
        </div>
      </main>
    </div>
  );
}
