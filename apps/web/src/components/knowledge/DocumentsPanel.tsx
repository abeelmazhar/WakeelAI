"use client";
/**
 * Day 7: upload documents and list them.
 *
 * Upload = <input type="file"> or drag & drop → FormData with one "file" →
 * POST /api/knowledge/documents (multipart). Several files are sent ONE BY
 * ONE, so each gets its own progress row and its own error.
 * We check size and extension here for a quick message; the API checks the
 * real bytes again (never trust the browser).
 * Day 8: each document shows if it is searchable (its chunk count), with a
 * Retry when indexing failed.
 */
import { useRef, useState, type DragEvent } from "react";
import { useTranslation } from "react-i18next";
import { DOC_ACCEPT, MAX_DOC_BYTES, MAX_DOCUMENTS, type DocumentResponse, type KnowledgeDocument } from "@wakeel/shared";
import { api } from "@/lib/api";
import { useApiErrors } from "@/i18n/useApiErrors";
import { useLocale } from "@/i18n/useLocale";
import { IconDownload, IconEye, IconFile, IconTrash, IconUpload } from "../icons";
import { buttonClass, Card } from "../ui";
import { DocumentViewer } from "./DocumentViewer";
import { IndexBadge } from "./SearchBanner";
import { formatBytes, formatDate } from "./format";

type Pending = { key: string; name: string; error?: string };
const ALLOWED = /\.(pdf|docx|txt|md)$/i;

const KIND_STYLE: Record<KnowledgeDocument["kind"], string> = {
  pdf: "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300",
  docx: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  txt: "bg-surface-2 text-muted",
};

export function DocumentsPanel({
  docs,
  setDocs,
  canEdit,
  searchEnabled,
}: {
  docs: KnowledgeDocument[];
  setDocs: (fn: (d: KnowledgeDocument[]) => KnowledgeDocument[]) => void;
  canEdit: boolean;
  searchEnabled: boolean;
}) {
  const { t } = useTranslation();
  const { lang } = useLocale();
  const errors = useApiErrors();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [dragging, setDragging] = useState(false);
  const [viewing, setViewing] = useState<KnowledgeDocument | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const setRow = (key: string, patch: Partial<Pending> | null) =>
    setPending((rows) => (patch ? rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) : rows.filter((r) => r.key !== key)));

  async function uploadAll(files: File[]) {
    const rows = files.map((f, i) => ({ key: `${Date.now()}-${i}-${f.name}`, name: f.name, file: f }));
    setPending((p) => [...rows.map(({ key, name }) => ({ key, name })), ...p]);
    for (const { key, file } of rows) {
      // Quick checks in the browser (the API checks again).
      if (!ALLOWED.test(file.name)) {
        setRow(key, { error: t("errors.unsupported_file") });
        continue;
      }
      if (file.size > MAX_DOC_BYTES) {
        setRow(key, { error: t("errors.payload_too_large") });
        continue;
      }
      const form = new FormData();
      form.append("file", file);
      try {
        const { document } = await api<DocumentResponse>("/api/knowledge/documents", { method: "POST", body: form });
        const { pages: _pages, ...listItem } = document; // the list never holds the text
        setDocs((d) => [listItem, ...d]);
        setRow(key, null);
      } catch (err) {
        setRow(key, { error: errors.message(err) ?? t("errors.unknown_error") });
      }
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (canEdit) void uploadAll([...e.dataTransfer.files]);
  }

  /** Day 8: index one document again (after "indexing failed"). */
  async function reindex(id: string) {
    setDeleteError(null);
    setDocs((d) => d.map((x) => (x.id === id ? { ...x, index: { status: "pending", chunkCount: 0 } } : x)));
    try {
      const { document } = await api<DocumentResponse>(`/api/knowledge/documents/${id}/reindex`, { method: "POST" });
      const { pages: _pages, ...listItem } = document;
      setDocs((d) => d.map((x) => (x.id === id ? listItem : x)));
    } catch (err) {
      setDeleteError(errors.message(err));
    }
  }

  async function remove(id: string) {
    setDeleteError(null);
    try {
      await api(`/api/knowledge/documents/${id}`, { method: "DELETE" });
      setDocs((d) => d.filter((x) => x.id !== id));
    } catch (err) {
      setDeleteError(errors.message(err));
    } finally {
      setConfirming(null);
    }
  }

  return (
    <div className="space-y-4">
      {canEdit && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${
            dragging ? "border-brand-500 bg-brand-50/70 dark:bg-brand-950/50" : "border-line bg-surface"
          }`}
        >
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300">
            <IconUpload width={22} height={22} />
          </span>
          <div>
            <p className="font-semibold">{t("knowledge.docs.dropTitle")}</p>
            <p className="mt-1 text-xs text-muted">{t("knowledge.docs.dropHint", { mb: MAX_DOC_BYTES / 1024 / 1024 })}</p>
          </div>
          <input
            ref={input}
            type="file"
            multiple
            accept={DOC_ACCEPT}
            hidden
            onChange={(e) => {
              void uploadAll([...(e.target.files ?? [])]);
              e.target.value = ""; // allow choosing the same file again
            }}
          />
          <button type="button" onClick={() => input.current?.click()} disabled={docs.length >= MAX_DOCUMENTS} className={buttonClass("primary", "px-4 py-2 text-sm")}>
            {t("knowledge.docs.choose")}
          </button>
        </div>
      )}

      {pending.length > 0 && (
        <ul className="space-y-2" aria-live="polite">
          {pending.map((p) => (
            <li key={p.key} className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm ${p.error ? "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40" : "border-line bg-surface"}`}>
              {p.error ? <IconFile className="shrink-0 text-red-600" /> : <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-brand-600 border-e-transparent" />}
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium"><bdi>{p.name}</bdi></p>
                <p className={`text-xs ${p.error ? "text-red-700 dark:text-red-300" : "text-muted"}`}>{p.error ? `${t("knowledge.docs.failed")}: ${p.error}` : t("knowledge.docs.uploading")}</p>
              </div>
              {p.error && (
                <button type="button" onClick={() => setRow(p.key, null)} className="text-xs font-semibold text-muted hover:text-ink">
                  {t("knowledge.docs.dismiss")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {deleteError && <p className="text-sm text-red-600">{deleteError}</p>}

      <div className="flex items-center justify-between text-xs text-muted">
        <span>{t("knowledge.docs.limit", { used: docs.length, max: MAX_DOCUMENTS })}</span>
      </div>

      {docs.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted">{t("knowledge.docs.empty")}</Card>
      ) : (
        <ul className="space-y-3">
          {docs.map((d) => (
            <li key={d.id}>
              <Card className="p-4">
                <div className="flex flex-wrap items-start gap-4">
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[11px] font-bold ${KIND_STYLE[d.kind]}`}>{t(`knowledge.kinds.${d.kind}`)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold"><bdi>{d.name}</bdi></p>
                    <p className="mt-0.5 text-xs text-muted">
                      {[t("knowledge.docs.pages", { count: d.pageCount }), t("knowledge.docs.chars", { count: d.charCount }), formatBytes(d.size, lang), formatDate(d.createdAt, lang)].join(" · ")}
                      {d.uploadedBy && <> · <bdi>{t("knowledge.docs.by", { name: d.uploadedBy })}</bdi></>}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {d.status === "ready" ? (
                        <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700 ring-1 ring-brand-200 dark:bg-brand-950 dark:text-brand-300 dark:ring-brand-800">{t("knowledge.docs.ready")}</span>
                      ) : (
                        <span className="rounded-full bg-gold-100 px-2 py-0.5 text-[11px] font-semibold text-gold-600 dark:bg-gold-400/10 dark:text-gold-300">{t("knowledge.docs.noText")}</span>
                      )}
                      {d.status === "ready" && searchEnabled && <IndexBadge index={d.index} onRetry={canEdit ? () => void reindex(d.id) : undefined} />}
                      {!d.stored && <span className="text-[11px] text-muted">{t("knowledge.docs.notStored")}</span>}
                    </div>
                    {d.status === "no_text" && <p className="mt-2 max-w-xl text-xs text-muted">{t("knowledge.docs.noTextHint")}</p>}
                    {d.truncated && <p className="mt-2 text-xs text-gold-600 dark:text-gold-300">{t("knowledge.docs.truncated")}</p>}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {confirming === d.id ? (
                      <>
                        <span className="text-xs font-medium text-red-600">{t("knowledge.docs.confirmDelete")}</span>
                        <button type="button" onClick={() => void remove(d.id)} className={buttonClass("primary", "bg-red-600 px-3 py-1.5 text-xs hover:bg-red-700")}>
                          {t("knowledge.docs.delete")}
                        </button>
                        <button type="button" onClick={() => setConfirming(null)} className={buttonClass("ghost", "px-3 py-1.5 text-xs")}>
                          {t("knowledge.docs.cancel")}
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" onClick={() => setViewing(d)} className={buttonClass("secondary", "gap-1.5 px-3 py-1.5 text-xs")}>
                          <IconEye width={15} height={15} /> {t("knowledge.docs.view")}
                        </button>
                        {d.stored && (
                          <a href={`/api/knowledge/documents/${d.id}/file`} download title={t("knowledge.docs.download")} aria-label={t("knowledge.docs.download")} className={buttonClass("ghost", "px-2.5 py-1.5 text-xs")}>
                            <IconDownload width={16} height={16} />
                          </a>
                        )}
                        {canEdit && (
                          <button type="button" onClick={() => setConfirming(d.id)} title={t("knowledge.docs.delete")} aria-label={t("knowledge.docs.delete")} className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950">
                            <IconTrash width={16} height={16} />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {viewing && <DocumentViewer doc={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
