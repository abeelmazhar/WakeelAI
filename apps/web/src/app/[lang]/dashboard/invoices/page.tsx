"use client";
/**
 * Day 17: Dashboard → Invoices & leads (/{lang}/dashboard/invoices).
 *
 * Two tabs:
 *   Invoices: the VAT invoices the agent issued for bookings (open as PDF).
 *   Leads:    customers who asked the team to contact them.
 * Without a VAT number (Settings) the agent can't issue invoices: a banner says so.
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useApiErrors } from "@/i18n/useApiErrors";
import { useLocale } from "@/i18n/useLocale";
import { useCanEdit, useMe } from "@/queries/auth";
import { useInvoices, useLeads } from "@/queries/invoices";
import { ErrorBox, Skeleton, SkeletonRows } from "@/components/ui";
import { IconReceipt, IconShield, IconUsers } from "@/components/icons";
import { InvoicesPanel } from "@/components/invoices/InvoicesPanel";
import { LeadsPanel } from "@/components/invoices/LeadsPanel";

type Tab = "invoices" | "leads";

export default function InvoicesPage() {
  const { t } = useTranslation();
  const { href } = useLocale();
  const me = useMe();
  const canEdit = useCanEdit();
  const invoicesQuery = useInvoices();
  const leadsQuery = useLeads();
  const [tab, setTab] = useState<Tab>("invoices");
  const newLeads = leadsQuery.data?.filter((l) => l.status === "new").length;

  const tabs: { key: Tab; icon: typeof IconReceipt; count: number | "loading" }[] = [
    { key: "invoices", icon: IconReceipt, count: invoicesQuery.data?.invoices.length ?? "loading" },
    { key: "leads", icon: IconUsers, count: newLeads ?? "loading" },
  ];

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-8">
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight">{t("invoices.title")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">{t("invoices.subtitle")}</p>
      </header>

      {me && !canEdit && (
        <p className="mb-5 flex items-center gap-2 rounded-xl bg-surface-2 px-4 py-3 text-sm text-muted">
          <IconShield width={16} height={16} /> {t("invoices.readOnly")}
        </p>
      )}

      {invoicesQuery.data && !invoicesQuery.data.vatNumberSet && (
        <p className="mb-5 rounded-xl border border-gold-300 bg-gold-100 px-4 py-3 text-sm text-gold-600 dark:border-gold-600 dark:bg-gold-400/10 dark:text-gold-200">
          {t("invoices.noVatBanner")}{" "}
          <Link href={href("/dashboard/settings")} className="font-semibold underline">{t("invoices.settingsLink")}</Link>
        </p>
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
            {t(`invoices.tabs.${key}`)}
            {count === "loading" ? (
              <Skeleton className="h-4 w-5 rounded-full" />
            ) : (
              <span className="rounded-full bg-brand-50 px-1.5 text-xs font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-300">{count}</span>
            )}
          </button>
        ))}
      </div>

      {tab === "invoices" ? (
        <TabBody error={invoicesQuery.error}>{invoicesQuery.data && <InvoicesPanel invoices={invoicesQuery.data.invoices} />}</TabBody>
      ) : (
        <TabBody error={leadsQuery.error}>{leadsQuery.data && <LeadsPanel leads={leadsQuery.data} canEdit={canEdit} />}</TabBody>
      )}
    </main>
  );
}

function TabBody({ error, children }: { error: unknown; children: ReactNode }) {
  const apiErrors = useApiErrors();
  if (error) return <ErrorBox>{apiErrors.message(error)}</ErrorBox>;
  return children || <SkeletonRows />;
}
