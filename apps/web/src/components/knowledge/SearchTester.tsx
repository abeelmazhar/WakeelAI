"use client";
/**
 * Day 9: "Test search": ask a question the way a customer would, and see the
 * chunks the AI agent would read to answer it (POST /api/knowledge/search).
 *
 * This is the "R" of RAG made visible. If the right chunk doesn't come up
 * here, the agent (Day 10) can't answer well either: the fix is in the
 * documents/FAQs (add the missing info, or an FAQ worded like customers ask).
 */
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { SearchResponse } from "@wakeel/shared";
import { api } from "@/lib/api";
import { useApiErrors } from "@/i18n/useApiErrors";
import { IconFile, IconHelp, IconSparkle } from "../icons";
import { Button, ErrorBox } from "../ui";

export function SearchTester({ enabled, empty }: { enabled: boolean; empty: boolean }) {
  const { t } = useTranslation();
  const errors = useApiErrors();
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [error, setError] = useState<unknown>(null);

  async function run(q: string) {
    if (q.trim().length < 2) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await api<SearchResponse>("/api/knowledge/search", { method: "POST", body: { query: q.trim(), limit: 5 } }));
    } catch (err) {
      setError(err);
      setResult(null);
    } finally {
      setBusy(false);
    }
  }
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void run(query);
  };

  if (!enabled) return <p className="rounded-xl bg-surface-2 px-4 py-3 text-sm text-muted">{t("knowledge.search.off")}</p>;

  const examples = (["a", "b", "c"] as const).map((k) => t(`knowledge.test.examples.${k}`));
  const anyRelevant = result?.results.some((h) => h.relevant);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t("knowledge.test.intro")}</p>
      <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row">
        <input
          dir="auto"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          maxLength={500}
          placeholder={t("knowledge.test.placeholder")}
          aria-label={t("knowledge.test.placeholder")}
          className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
        />
        <Button type="submit" busy={busy} disabled={query.trim().length < 2}>
          {t("knowledge.test.search")}
        </Button>
      </form>
      <div className="flex flex-wrap gap-2">
        {examples.map((ex) => (
          <button
            key={ex}
            type="button"
            dir="auto"
            onClick={() => {
              setQuery(ex);
              void run(ex);
            }}
            className="rounded-full border border-line px-3 py-1 text-xs text-muted transition hover:border-brand-300 hover:text-ink"
          >
            {ex}
          </button>
        ))}
      </div>

      {empty && <p className="text-sm text-muted">{t("knowledge.test.nothingYet")}</p>}
      {error ? <ErrorBox>{errors.message(error)}</ErrorBox> : null}

      {result && (
        <section aria-live="polite" className="space-y-3">
          <p className="text-xs text-muted">
            {t("knowledge.test.found", { count: result.results.length })} · {t("knowledge.test.took", { ms: result.tookMs })}
          </p>
          {result.results.length > 0 && !anyRelevant && (
            <p className="rounded-xl border border-gold-300/60 bg-gold-100/60 px-4 py-3 text-sm text-gold-600 dark:border-gold-400/20 dark:bg-gold-400/10 dark:text-gold-300">
              {t("knowledge.test.noneRelevant")}
            </p>
          )}
          {result.results.map((h, i) => (
            <article key={`${h.sourceId}-${h.index}`} className={`rounded-xl border p-4 ${h.relevant ? "border-line" : "border-dashed border-line opacity-70"}`}>
              <header className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="font-semibold text-muted">#{i + 1}</span>
                <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-brand-700 dark:text-brand-300">
                  {h.source === "faq" ? <IconHelp width={14} height={14} /> : <IconFile width={14} height={14} />}
                  <bdi className="truncate">{h.source === "faq" ? t("knowledge.test.faq") : h.sourceName}</bdi>
                </span>
                {h.page !== null && <span className="text-muted">{t("knowledge.search.page", { n: h.page })}</span>}
                <span className="ms-auto inline-flex items-center gap-2">
                  {/* score 0..1: the bar starts at 0.5 (= unrelated) so differences are visible */}
                  <span className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                    <span className={`block h-full rounded-full ${h.relevant ? "bg-brand-500" : "bg-muted/40"}`} style={{ width: `${Math.max(0, Math.min(1, (h.score - 0.5) * 2)) * 100}%` }} />
                  </span>
                  <span dir="ltr" className="font-mono text-muted">{h.score.toFixed(3)}</span>
                  <span className={`rounded-full px-2 py-0.5 font-semibold ${h.relevant ? "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300" : "bg-surface-2 text-muted"}`}>
                    {h.relevant ? (
                      <span className="inline-flex items-center gap-1">
                        <IconSparkle width={11} height={11} /> {t("knowledge.test.strong")}
                      </span>
                    ) : (
                      t("knowledge.test.weak")
                    )}
                  </span>
                </span>
              </header>
              <div className="space-y-1 text-sm leading-6">
                {h.text.split("\n").map((line, j) => (line.trim() ? <p key={j} dir="auto">{line}</p> : null))}
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
