"use client";
/**
 * Day 17: the invoices the agent issued, newest first. Each opens as a PDF
 * (made by the API from the saved invoice). Invoices can't be edited or
 * deleted: a tax invoice is a record.
 */
import { useTranslation } from "react-i18next";
import type { Invoice } from "@wakeel/shared";
import { IconBot, IconDownload } from "../icons";
import { Card } from "../ui";
import { formatDay, formatPrice, formatTime } from "../bookings/format";

export function InvoicesPanel({ invoices }: { invoices: Invoice[] }) {
  const { t } = useTranslation();
  if (!invoices.length) return <Card className="p-8 text-center text-sm text-muted">{t("invoices.empty")}</Card>;
  return (
    <ul className="space-y-2">
      {invoices.map((inv) => (
        <InvoiceRow key={inv.id} invoice={inv} />
      ))}
    </ul>
  );
}

function InvoiceRow({ invoice: inv }: { invoice: Invoice }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const issued = new Date(inv.issuedAt);
  return (
    <li>
      <Card className="flex flex-wrap items-center gap-4 p-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span dir="ltr" className="rounded-md bg-surface-2 px-2 py-0.5 font-mono text-sm font-semibold">{inv.number}</span>
            <span dir="auto" className="font-semibold">{inv.customerName}</span>
          </div>
          <p dir="auto" className="mt-1 text-sm">{inv.lines.map((l) => l.description).join(", ")}</p>
          <p className="mt-1 text-xs text-muted">
            {t("invoices.booking", { code: inv.bookingCode, date: formatDay(inv.appointment.date, lang), time: formatTime(inv.appointment.time, lang) })}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-muted">{new Intl.DateTimeFormat(lang === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Riyadh" }).format(issued)}</span>
            <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-sky-700 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-300">
              <IconBot width={12} height={12} /> {t(`invoices.channel.${inv.channel}`)}
            </span>
          </div>
        </div>
        <div className="text-end">
          <p className="text-lg font-bold tabular-nums">{formatPrice(inv.totalHalalas, lang)}</p>
          <p className="text-xs text-muted">{t("invoices.breakdown", { net: formatPrice(inv.netHalalas, lang), vat: formatPrice(inv.vatHalalas, lang) })}</p>
          <a
            href={`/api/invoices/${inv.id}/pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-surface-2 dark:text-brand-300"
          >
            <IconDownload width={14} height={14} /> {t("invoices.open")}
          </a>
        </div>
      </Card>
    </li>
  );
}
