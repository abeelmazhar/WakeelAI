"use client";
/**
 * Dashboard status card: calls GET /api/health and shows whether the API,
 * the AI provider and the database are working.
 *
 * "use client" = this component runs in the BROWSER (it needs useEffect and
 * fetch after the page loads). Without it, Next.js renders components on the
 * server by default.
 *
 * NEXT_PUBLIC_API_URL: only env vars that start with NEXT_PUBLIC_ are sent to
 * the browser. That is on purpose: secrets (keys) must never start with it.
 */
import { useCallback, useEffect, useState } from "react";
import type { HealthResponse } from "@wakeel/shared";

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, "");

type State =
  | { kind: "loading" }
  | { kind: "ok"; health: HealthResponse; ms: number }
  | { kind: "down"; message: string };

export function ApiStatus() {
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
      setState({ kind: "down", message: `Can't reach the API at ${API_URL}` });
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  return (
    <section className="w-full max-w-md rounded-xl border border-zinc-200 p-5 text-left dark:border-zinc-800">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-semibold">System status</h2>
        <button onClick={check} className="text-sm text-teal-700 hover:underline dark:text-teal-400">
          Refresh
        </button>
      </div>

      {state.kind === "loading" && <p className="text-sm text-zinc-500">Checking…</p>}
      {state.kind === "down" && <Row label="API" value={state.message} good={false} />}
      {state.kind === "ok" && (
        <dl className="space-y-2 text-sm">
          <Row label="API" value={`${state.health.status} · ${state.ms} ms · ${state.health.environment}`} good={state.health.status === "ok"} />
          <Row
            label="AI"
            value={`${state.health.ai.provider} · ${state.health.ai.model}`}
            good={state.health.ai.provider !== "echo"}
            warn={state.health.ai.provider === "echo"}
          />
          <Row
            label="Database"
            value={state.health.db.status.replace("_", " ") + (state.health.db.latencyMs ? ` · ${state.health.db.latencyMs} ms` : "")}
            good={state.health.db.status === "connected"}
            warn={state.health.db.status === "not_configured"}
          />
        </dl>
      )}
      <p className="mt-3 text-xs text-zinc-500">API: {API_URL}</p>
    </section>
  );
}

function Row({ label, value, good, warn }: { label: string; value: string; good: boolean; warn?: boolean }) {
  const dot = good ? "bg-emerald-500" : warn ? "bg-amber-500" : "bg-red-500";
  return (
    <div className="flex items-center gap-3">
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} aria-hidden />
      <dt className="w-20 shrink-0 text-zinc-500">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
