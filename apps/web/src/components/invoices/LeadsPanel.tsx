"use client";
/**
 * Day 17: customers who asked the team to contact them (saved by the agent),
 * newest first. Owners and managers mark a lead as contacted after calling.
 */
import { useTranslation } from "react-i18next";
import type { Lead } from "@wakeel/shared";
import { useSetLeadStatus } from "@/queries/invoices";
import { useApiErrors } from "@/i18n/useApiErrors";
import { IconBot, IconCheck } from "../icons";
import { buttonClass, Card, ErrorBox } from "../ui";

export function LeadsPanel({ leads, canEdit }: { leads: Lead[]; canEdit: boolean }) {
  const { t } = useTranslation();
  if (!leads.length) return <Card className="p-8 text-center text-sm text-muted">{t("invoices.leadsEmpty")}</Card>;
  return (
    <ul className="space-y-2">
      {leads.map((l) => (
        <LeadRow key={l.id} lead={l} canEdit={canEdit} />
      ))}
    </ul>
  );
}

function LeadRow({ lead: l, canEdit }: { lead: Lead; canEdit: boolean }) {
  const { t, i18n } = useTranslation();
  const apiErrors = useApiErrors();
  const setStatus = useSetLeadStatus();
  const isNew = l.status === "new";
  return (
    <li>
      <Card className={`flex flex-wrap items-start gap-4 p-4 ${isNew ? "" : "opacity-75"}`}>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <span dir="auto" className="font-semibold">{l.customerName}</span>
            <a dir="ltr" href={`tel:${l.customerPhone}`} className="text-sm text-brand-700 hover:underline dark:text-brand-300">{l.customerPhone}</a>
          </p>
          <p dir="auto" className="mt-1 text-sm">“{l.need}”</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            <span className={`rounded-md px-2 py-0.5 font-semibold ${isNew ? "bg-gold-100 text-gold-600 dark:bg-gold-400/10 dark:text-gold-200" : "bg-surface-2 text-muted"}`}>{t(`invoices.leadStatus.${l.status}`)}</span>
            <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-sky-700 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-300">
              <IconBot width={12} height={12} /> {t(`invoices.channel.${l.channel}`)}
            </span>
            <span className="text-muted">{new Intl.DateTimeFormat(i18n.language === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Riyadh" }).format(new Date(l.updatedAt))}</span>
          </div>
        </div>
        {canEdit && (
          <div className="flex shrink-0 flex-col items-end gap-2">
            <button
              type="button"
              disabled={setStatus.isPending}
              onClick={() => setStatus.mutate({ id: l.id, status: isNew ? "contacted" : "new" })}
              className={buttonClass(isNew ? "primary" : "ghost", "px-3 py-1.5 text-xs")}
            >
              {isNew && <IconCheck width={14} height={14} />} {t(isNew ? "invoices.markContacted" : "invoices.markNew")}
            </button>
            <ErrorBox>{apiErrors.message(setStatus.error)}</ErrorBox>
          </div>
        )}
      </Card>
    </li>
  );
}
