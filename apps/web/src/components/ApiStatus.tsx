"use client";
/**
 * Dashboard status card: calls GET /api/health and shows whether the API,
 * the AI provider and the database are working.
 *
 * "use client" = this component runs in the BROWSER (it calls the API after
 * the page loads, through the useHealth query). Without it, Next.js renders components on the
 * server by default.
 *
 * Since Day 4 it calls "/api/health" on the dashboard's OWN domain;
 * next.config.ts forwards /api/* to the Express API (see the comment there).
 */
import { useTranslation } from "react-i18next";
import { useHealth } from "@/queries/health";
import { IconRefresh } from "./icons";
import { Skeleton } from "./ui";

export function ApiStatus() {
  const { t } = useTranslation();
  const { data, isError, isFetching, refetch } = useHealth();

  return (
    <section className="w-full rounded-2xl border border-line bg-surface/90 p-5 text-start shadow-sm backdrop-blur">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-60" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brand-500" />
          </span>
          <h2 className="text-sm font-semibold">{t("status.title")}</h2>
        </div>
        <button onClick={() => void refetch()} disabled={isFetching} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-950">
          <IconRefresh width={14} height={14} /> {t("status.refresh")}
        </button>
      </div>

      {isFetching ? (
        <div className="space-y-2.5" aria-label={t("status.checking")}>
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-9 rounded-xl" />)}
        </div>
      ) : isError || !data ? (
        <Row label={t("status.api")} value={t("status.unreachable")} good={false} />
      ) : (
        <dl className="space-y-2.5 text-sm">
          <Row label={t("status.api")} value={`${data.health.status} · ${data.ms} ms · ${data.health.environment}`} good={data.health.status === "ok"} />
          <Row
            label={t("status.ai")}
            value={`${data.health.ai.provider} · ${data.health.ai.model}`}
            good={data.health.ai.provider !== "echo"}
            warn={data.health.ai.provider === "echo"}
          />
          <Row
            label={t("status.database")}
            value={data.health.db.status.replace("_", " ") + (data.health.db.latencyMs ? ` · ${data.health.db.latencyMs} ms` : "")}
            good={data.health.db.status === "connected"}
            warn={data.health.db.status === "not_configured"}
          />
        </dl>
      )}
    </section>
  );
}

function Row({ label, value, good, warn }: { label: string; value: string; good: boolean; warn?: boolean }) {
  const tone = good
    ? "bg-brand-50 text-brand-700 ring-brand-200 dark:bg-brand-950 dark:text-brand-300 dark:ring-brand-900"
    : warn
      ? "bg-gold-100 text-gold-600 ring-gold-200 dark:bg-gold-400/10 dark:text-gold-300 dark:ring-gold-600/30"
      : "bg-red-50 text-red-700 ring-red-200 dark:bg-red-950 dark:text-red-300 dark:ring-red-900";
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-2/60 px-3 py-2">
      <dt className="text-muted">{label}</dt>
      <dd dir="ltr" className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${tone}`}>{value}</dd>
    </div>
  );
}
