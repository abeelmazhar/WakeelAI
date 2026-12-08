"use client";
/**
 * Day 7: shows a document's EXTRACTED text, page by page, in a side panel.
 * This is the "done when" made visible: the file is in the list, and here is
 * the text the AI agent will read. Each line gets dir="auto", so Arabic lines
 * read right-to-left and English lines left-to-right, in the same document.
 *
 * Day 8: a second tab, "Chunks": the pieces the AI actually searches, each
 * with its page and the first numbers of its embedding (vector).
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ChunksResponse, DocumentResponse, KnowledgeDocument, KnowledgeDocumentDetail } from "@wakeel/shared";
import { api } from "@/lib/api";
import { useApiErrors } from "@/i18n/useApiErrors";
import { IconClose } from "../icons";
import { ErrorBox } from "../ui";

type Tab = "text" | "chunks";

export function DocumentViewer({ doc, onClose }: { doc: KnowledgeDocument; onClose: () => void }) {
  const { t } = useTranslation();
  const errors = useApiErrors();
  const [tab, setTab] = useState<Tab>("text");
  const [detail, setDetail] = useState<KnowledgeDocumentDetail | null>(null);
  const [chunks, setChunks] = useState<ChunksResponse | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let alive = true;
    api<DocumentResponse>(`/api/knowledge/documents/${doc.id}`)
      .then((r) => alive && setDetail(r.document))
      .catch((e) => alive && setError(e));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      alive = false;
      window.removeEventListener("keydown", onKey);
    };
  }, [doc.id, onClose]);

  // Chunks load only when their tab is opened.
  useEffect(() => {
    if (tab !== "chunks" || chunks) return;
    let alive = true;
    api<ChunksResponse>(`/api/knowledge/documents/${doc.id}/chunks`)
      .then((r) => alive && setChunks(r))
      .catch((e) => alive && setError(e));
    return () => {
      alive = false;
    };
  }, [tab, chunks, doc.id]);

  const loading = <div className="space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="h-4 animate-pulse rounded bg-surface-2" style={{ width: `${90 - i * 12}%` }} />)}</div>;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="viewer-title">
      <button type="button" aria-label={t("knowledge.docs.close")} onClick={onClose} className="absolute inset-0 bg-black/40 backdrop-blur-[1px]" />
      <aside className="relative flex h-full w-full max-w-2xl flex-col bg-surface shadow-2xl">
        <header className="border-b border-line px-6 pt-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted">{t("knowledge.docs.extracted")}</p>
              <h2 id="viewer-title" className="truncate text-lg font-semibold"><bdi>{doc.name}</bdi></h2>
              <p className="mt-0.5 text-xs text-muted">{t("knowledge.docs.extractedHint")}</p>
            </div>
            <button type="button" onClick={onClose} aria-label={t("knowledge.docs.close")} className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-ink">
              <IconClose />
            </button>
          </div>
          <div role="tablist" className="mt-3 flex gap-1">
            {(["text", "chunks"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition ${tab === k ? "border-brand-600 text-ink" : "border-transparent text-muted hover:text-ink"}`}
              >
                {k === "text" ? t("knowledge.search.tabText") : t("knowledge.search.tabChunks")}
                {k === "chunks" && doc.index.status === "ready" && <span className="ms-1.5 text-xs text-muted">{doc.index.chunkCount}</span>}
              </button>
            ))}
          </div>
        </header>
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error ? (
            <ErrorBox>{errors.message(error)}</ErrorBox>
          ) : tab === "text" ? (
            !detail ? (
              loading
            ) : (
              <div className="space-y-6">
                {detail.pages.map((p) => (
                  <section key={p.page}>
                    {detail.pages.length > 1 || detail.kind === "pdf" ? (
                      <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">
                        {t("knowledge.docs.page", { n: p.page })}
                        <span className="h-px flex-1 bg-line" />
                      </h3>
                    ) : null}
                    {p.text ? (
                      <div className="space-y-1.5 text-sm leading-7">
                        {p.text.split("\n").map((line, i) => (line.trim() ? <p key={i} dir="auto">{line}</p> : <div key={i} className="h-2" />))}
                      </div>
                    ) : (
                      <p className="text-sm italic text-muted">{t("knowledge.docs.emptyPage")}</p>
                    )}
                  </section>
                ))}
              </div>
            )
          ) : !chunks ? (
            loading
          ) : chunks.chunks.length === 0 ? (
            <p className="text-sm text-muted">{t("knowledge.search.noChunks")}</p>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-muted">
                {t("knowledge.search.chunksHint", { dims: chunks.chunks[0].dimensions })}
                {chunks.model && <> · <bdi>{t("knowledge.search.model", { model: chunks.model })}</bdi></>}
              </p>
              {chunks.chunks.map((c) => (
                <section key={c.index} className="rounded-xl border border-line p-4">
                  <h3 className="mb-2 flex flex-wrap items-center gap-x-2 text-xs font-semibold text-brand-700 dark:text-brand-300">
                    {t("knowledge.search.chunk", { n: c.index + 1 })}
                    <span className="font-normal text-muted">
                      {c.page !== null && <>{t("knowledge.search.page", { n: c.page })} · </>}
                      {t("knowledge.search.chars", { count: c.charCount })}
                    </span>
                  </h3>
                  <div className="space-y-1 text-sm leading-6">
                    {c.text.split("\n").map((line, i) => (
                      <p key={i} dir="auto">{line}</p>
                    ))}
                  </div>
                  {/* The vector: always left-to-right, it's a list of numbers. */}
                  <p dir="ltr" className="mt-3 truncate rounded-lg bg-surface-2 px-3 py-1.5 font-mono text-[11px] text-muted">
                    <span className="font-sans font-semibold">{t("knowledge.search.vector")}:</span> [{c.preview.map((n) => n.toFixed(4)).join(", ")}, {t("knowledge.search.more", { count: c.dimensions - c.preview.length })}]
                  </p>
                </section>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
