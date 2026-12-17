"use client";
/**
 * Day 15: Dashboard → Bookings (/{lang}/dashboard/bookings).
 *
 * Two tabs:
 *   Bookings: what the agent booked from customers' chats (upcoming, past,
 *             cancelled). Owners and managers can cancel one.
 *   Services: what can be booked, with its length and price. The agent only
 *             offers active services, and only books free times within the
 *             opening hours (Settings).
 * Reviewers see everything read-only (the API would answer 403 anyway).
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useApiErrors } from "@/i18n/useApiErrors";
import { useLocale } from "@/i18n/useLocale";
import { useCanEdit, useMe } from "@/queries/auth";
import { useServices } from "@/queries/bookings";
import { ErrorBox, Skeleton, SkeletonRows } from "@/components/ui";
import { IconCalendar, IconClock, IconShield } from "@/components/icons";
import { BookingsPanel } from "@/components/bookings/BookingsPanel";
import { ServicesPanel } from "@/components/bookings/ServicesPanel";

type Tab = "bookings" | "services";

export default function BookingsPage() {
  const { t } = useTranslation();
  const { href } = useLocale();
  const me = useMe();
  const canEdit = useCanEdit();
  const servicesQuery = useServices();
  const services = servicesQuery.data;
  const [tab, setTab] = useState<Tab>("bookings");
  const activeCount = services?.filter((s) => s.active).length;

  const tabs: { key: Tab; icon: typeof IconCalendar; count: number | "loading" | null }[] = [
    { key: "bookings", icon: IconCalendar, count: null },
    { key: "services", icon: IconClock, count: services?.length ?? "loading" },
  ];

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-8">
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight">{t("bookings.title")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          {t("bookings.subtitle")}{" "}
          <Link href={href("/dashboard/settings")} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">{t("bookings.hoursLink")}</Link>.
        </p>
      </header>

      {me && !canEdit && (
        <p className="mb-5 flex items-center gap-2 rounded-xl bg-surface-2 px-4 py-3 text-sm text-muted">
          <IconShield width={16} height={16} /> {t("bookings.readOnly")}
        </p>
      )}

      {activeCount === 0 && (
        <p className="mb-5 rounded-xl border border-gold-300 bg-gold-100 px-4 py-3 text-sm text-gold-600 dark:border-gold-600 dark:bg-gold-400/10 dark:text-gold-200">{t("bookings.noServicesBanner")}</p>
      )}

      <div role="tablist" className="mb-5 inline-flex rounded-xl bg-surface-2 p-1">
        {tabs.map(({ key, icon: I, count }) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${tab === key ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}
          >
            <I width={16} height={16} />
            {t(`bookings.tabs.${key}`)}
            {count === "loading" ? (
              <Skeleton className="h-4 w-5 rounded-full" />
            ) : (
              count !== null && <span className="rounded-full bg-brand-50 px-1.5 text-xs font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-300">{count}</span>
            )}
          </button>
        ))}
      </div>

      {tab === "bookings" ? (
        <BookingsPanel canEdit={canEdit} hasServices={!!activeCount} />
      ) : (
        <TabBody error={servicesQuery.error}>{services && <ServicesPanel services={services} canEdit={canEdit} />}</TabBody>
      )}
    </main>
  );
}

function TabBody({ error, children }: { error: unknown; children: ReactNode }) {
  const apiErrors = useApiErrors();
  if (error) return <ErrorBox>{apiErrors.message(error)}</ErrorBox>;
  return children || <SkeletonRows />;
}
