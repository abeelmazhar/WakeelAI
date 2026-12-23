"use client";
/**
 * Day 19: Dashboard → Approvals (/{lang}/dashboard/approvals).
 *
 * Risky things the agent may not do on its own (today: cancelling a booking)
 * wait here. Approve runs the action; Reject leaves everything as it is.
 * Either way the customer gets the answer in their website chat.
 * Owners, managers AND reviewers can decide.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ApprovalFilter, ApprovalSummary } from "@wakeel/shared";
import { useApiErrors } from "@/i18n/useApiErrors";
import { useApprovals, useDecide } from "@/queries/approvals";
import { Card, ErrorBox, SkeletonRows, buttonClass } from "@/components/ui";
import { IconBot, IconCalendar, IconCheck, IconClose } from "@/components/icons";

export default function ApprovalsPage() {
  const { t } = useTranslation();
  const apiErrors = useApiErrors();
  const [filter, setFilter] = useState<ApprovalFilter>("pending");
  const list = useApprovals(filter);
  const pending = list.data?.pendingCount;

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-8">
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight">{t("approvals.title")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">{t("approvals.subtitle")}</p>
      </header>

      <div role="tablist" className="mb-5 inline-flex rounded-xl bg-surface-2 p-1">
        {(["pending", "done"] as const).map((f) => (
          <button
            key={f}
            role="tab"
            type="button"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${filter === f ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}
          >
            {t(`approvals.filters.${f}`)}
            {f === "pending" && !!pending && <span className="rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">{pending}</span>}
          </button>
        ))}
      </div>

      {list.error ? (
        <ErrorBox>{apiErrors.message(list.error)}</ErrorBox>
      ) : !list.data ? (
        <SkeletonRows />
      ) : !list.data.approvals.length ? (
        <Card className="p-8 text-center text-sm text-muted">{t(`approvals.empty.${filter}`)}</Card>
      ) : (
        <ul className="space-y-2">
          {list.data.approvals.map((a) => (
            <ApprovalRow key={a.id} a={a} />
          ))}
        </ul>
      )}
    </main>
  );
}

function when(iso: string, lang: string) {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Riyadh" }).format(new Date(iso));
}

const STATUS_STYLE: Record<ApprovalSummary["status"], string> = {
  pending: "bg-gold-100 text-gold-600 dark:bg-gold-400/10 dark:text-gold-200",
  approved: "bg-brand-50 text-brand-800 dark:bg-brand-950 dark:text-brand-200",
  rejected: "bg-surface-2 text-muted",
  failed: "bg-red-50 text-red-700 dark:bg-red-400/10 dark:text-red-300",
};

function ApprovalRow({ a }: { a: ApprovalSummary }) {
  const { t, i18n } = useTranslation();
  const apiErrors = useApiErrors();
  const decide = useDecide();
  const pending = a.status === "pending";
  const busy = decide.isPending ? decide.variables?.decision : null;

  return (
    <li>
      <Card className="flex flex-wrap items-start gap-4 p-4">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            <IconCalendar width={16} height={16} className="shrink-0 text-brand-700 dark:text-brand-300" />
            {t(`approvals.action.${a.action}`)}
            {a.booking && <span dir="ltr" className="font-mono text-sm">{a.booking.code}</span>}
          </p>
          {a.booking && (
            <p dir="auto" className="mt-1 text-sm">
              {a.booking.service} · <bdi>{a.booking.date}</bdi> · <bdi>{a.booking.time}</bdi>
            </p>
          )}
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
            <span dir="auto">{a.customer.name}</span>
            {a.customer.phoneMasked && <span dir="ltr">{a.customer.phoneMasked}</span>}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            <span className={`rounded-md px-2 py-0.5 font-semibold ${STATUS_STYLE[a.status]}`}>{t(`approvals.status.${a.status}`)}</span>
            <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-sky-700 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-300">
              <IconBot width={12} height={12} /> {t(`invoices.channel.${a.channel}`)}
            </span>
            <span className="text-muted">{t("approvals.requested", { when: when(a.requestedAt, i18n.language) })}</span>
            {a.decidedBy && a.decidedAt && (
              <span className="text-muted">
                · <bdi dir="auto">{a.decidedBy.name}</bdi> · <span>{when(a.decidedAt, i18n.language)}</span>
              </span>
            )}
          </div>
          {a.failReason && <p className="mt-2 text-xs text-red-700 dark:text-red-300">{t(`approvals.fail.${a.failReason}`, { defaultValue: a.failReason })}</p>}
        </div>
        {pending && (
          <div className="flex shrink-0 flex-col items-end gap-2">
            <div className="flex gap-2">
              <button type="button" disabled={!!busy} onClick={() => decide.mutate({ id: a.id, decision: "approve" })} className={buttonClass("primary", "px-3 py-1.5 text-xs")}>
                <IconCheck width={14} height={14} /> {busy === "approve" ? t("approvals.working") : t("approvals.approve")}
              </button>
              <button type="button" disabled={!!busy} onClick={() => decide.mutate({ id: a.id, decision: "reject" })} className={buttonClass("ghost", "px-3 py-1.5 text-xs")}>
                <IconClose width={14} height={14} /> {busy === "reject" ? t("approvals.working") : t("approvals.reject")}
              </button>
            </div>
            <ErrorBox>{apiErrors.message(decide.error)}</ErrorBox>
          </div>
        )}
      </Card>
    </li>
  );
}

