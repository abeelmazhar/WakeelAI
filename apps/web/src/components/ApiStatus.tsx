"use client";
/**
 * Dashboard status card: calls GET /api/health and shows whether the API,
 * the AI provider and the database are working.
 *
 * "use client" = this component runs in the BROWSER (it needs useEffect and
 * fetch after the page loads). Without it, Next.js renders components on the
 * server by default.
 *
 * Since Day 4 it calls "/api/health" on the dashboard's OWN domain;
 * next.config.ts forwards /api/* to the Express API (see the comment there).
 */
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { HealthResponse } from "@wakeel/shared";
import { IconRefresh } from "./icons";

const API_URL = ""; // same origin → forwarded to the API by next.config.ts

type State =
  | { kind: "loading" }
  | { kind: "ok"; health: HealthResponse; ms: number }
  | { kind: "down"; message: string };

export function ApiStatus() {
  const { t } = useTranslation();
  const [state, setState] = useState<State>({ kind: "loading" });

  const check = useCallback(async () => {
    setState({ kind: "loading" });
    const started = performance.now();
    try {
      // 503 still has a JSON body (status "degraded"), so read it either way.
      const res = await fetch(`${API_URL}/api/health`, { cache: "no-store" });
      const health = (await res.json()) as HealthResponse;
      setState({ kind: "ok", health, ms: Math.round(performance.now() - started) });
    } catch {
      setState({ kind: "down", message: "unreachable" });
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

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
        <button onClick={check} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-950">
          <IconRefresh width={14} height={14} /> {t("status.refresh")}
        </button>
      </div>

      {state.kind === "loading" && <p className="text-sm text-muted">{t("status.checking")}</p>}
      {state.kind === "down" && <Row label={t("status.api")} value={t("status.unreachable")} good={false} />}
      {state.kind === "ok" && (
        <dl className="space-y-2.5 text-sm">
          <Row label={t("status.api")} value={`${state.health.status} · ${state.ms} ms · ${state.health.environment}`} good={state.health.status === "ok"} />
          <Row
            label={t("status.ai")}
            value={`${state.health.ai.provider} · ${state.health.ai.model}`}
            good={state.health.ai.provider !== "echo"}
            warn={state.health.ai.provider === "echo"}
          />
          <Row
            label={t("status.database")}
            value={state.health.db.status.replace("_", " ") + (state.health.db.latencyMs ? ` · ${state.health.db.latencyMs} ms` : "")}
            good={state.health.db.status === "connected"}
            warn={state.health.db.status === "not_configured"}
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
