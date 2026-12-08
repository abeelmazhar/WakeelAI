"use client";
/**
 * Day 8: "Is my knowledge searchable by the AI?"
 *
 * SearchBanner: one line above the tabs.
 *  - search off on the server → explains why the agent can't use the files yet
 *  - some items not indexed (uploaded before Day 8, or a failure) → a button
 *    that calls POST /api/knowledge/reindex again and again until nothing is
 *    left (the API does a few items per call, so no request runs too long)
 * IndexBadge: the small status pill on each document/FAQ.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { IndexInfo, ReindexResponse } from "@wakeel/shared";
import { api } from "@/lib/api";
import { useApiErrors } from "@/i18n/useApiErrors";
import { IconRefresh, IconSparkle } from "../icons";
import { Button } from "../ui";

export function SearchBanner({ enabled, unindexed, canEdit, onIndexed }: { enabled: boolean; unindexed: number; canEdit: boolean; onIndexed: () => Promise<unknown> }) {
  const { t } = useTranslation();
  const errors = useApiErrors();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function indexAll() {
    setBusy(true);
    setMessage(null);
    let failed = 0;
    try {
      for (let round = 0; round < 20; round++) {
        const r = await api<ReindexResponse>("/api/knowledge/reindex", { method: "POST" });
        failed += r.failed;
        if (r.remaining === 0) break;
      }
      setMessage(failed ? { ok: false, text: t("knowledge.search.indexSomeFailed", { count: failed }) } : { ok: true, text: t("knowledge.search.indexDone") });
    } catch (err) {
      setMessage({ ok: false, text: errors.message(err) ?? t("errors.unknown_error") });
    } finally {
      await onIndexed();
      setBusy(false);
    }
  }

  if (!enabled) {
    return <p className="mb-5 rounded-xl border border-gold-300/60 bg-gold-100/60 px-4 py-3 text-sm text-gold-600 dark:border-gold-400/20 dark:bg-gold-400/10 dark:text-gold-300">{t("knowledge.search.off")}</p>;
  }
  if (unindexed === 0 && !message) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-brand-200 bg-brand-50/70 px-4 py-3 text-sm dark:border-brand-800 dark:bg-brand-950/40" aria-live="polite">
      <IconSparkle width={18} height={18} className="shrink-0 text-brand-700 dark:text-brand-300" />
      <span className="flex-1">
        {message ? <span className={message.ok ? "text-brand-800 dark:text-brand-200" : "text-red-700 dark:text-red-300"}>{message.text}</span> : t("knowledge.search.unindexed", { count: unindexed })}
      </span>
      {canEdit && unindexed > 0 && (
        <Button type="button" busy={busy} onClick={() => void indexAll()} className="px-3.5 py-1.5 text-xs">
          {busy ? t("knowledge.search.indexing") : t("knowledge.search.indexNow")}
        </Button>
      )}
    </div>
  );
}

const REASONS = ["embedding_quota", "embedding_failed", "embedding_config"] as const;

export function IndexBadge({ index, faq = false, onRetry }: { index: IndexInfo; faq?: boolean; onRetry?: () => void }) {
  const { t } = useTranslation();
  if (index.status === "off") return null; // the banner already explains it
  if (index.status === "ready") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-900">
        <IconSparkle width={12} height={12} />
        {faq ? t("knowledge.search.faqIndexed") : t("knowledge.search.indexed", { count: index.chunkCount })}
      </span>
    );
  }
  const reason = REASONS.find((r) => r === index.error);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-[11px]">
      <span className={`rounded-full px-2 py-0.5 font-semibold ${index.status === "failed" ? "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300" : "bg-surface-2 text-muted"}`}>
        {index.status === "failed" ? t("knowledge.search.failed") : t("knowledge.search.pending")}
      </span>
      {reason && <span className="text-muted">{t(`knowledge.search.reasons.${reason}`)}</span>}
      {onRetry && index.status === "failed" && (
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline dark:text-brand-300">
          <IconRefresh width={12} height={12} /> {t("knowledge.search.retry")}
        </button>
      )}
    </span>
  );
}
