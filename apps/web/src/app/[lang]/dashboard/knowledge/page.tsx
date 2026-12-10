"use client";
/**
 * Day 7: Dashboard → Knowledge base (/{lang}/dashboard/knowledge).
 *
 * Two tabs:
 *   Documents: upload PDF/DOCX/TXT → the API extracts the text → the file
 *              appears in the list; "View text" shows what the AI will read.
 *   FAQs:      add/edit/delete short question/answer pairs.
 *
 * Both lists load when the page opens (useDocuments + useFaqs, in parallel),
 * so both tab counts are right at once. Each tab waits only for its OWN
 * list: the title and tabs show immediately, the list area is a skeleton.
 * Reviewers see everything read-only (the API would answer 403 anyway).
 *
 * Day 8: every document/FAQ also shows if it is SEARCHABLE (cut into chunks
 * with embeddings). Items from before Day 8, or whose indexing failed, can be
 * indexed with one button (SearchBanner).
 *
 * Day 9: a third tab, "Test search": type a customer question and see which
 * chunks the AI agent would read to answer it (SearchTester).
 */
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useApiErrors } from "@/i18n/useApiErrors";
import { useCanEdit, useMe } from "@/queries/auth";
import { useDocuments, useFaqs } from "@/queries/knowledge";
import { ErrorBox, Skeleton, SkeletonRows } from "@/components/ui";
import { IconFile, IconHelp, IconSearch, IconShield } from "@/components/icons";
import { DocumentsPanel } from "@/components/knowledge/DocumentsPanel";
import { FaqsPanel } from "@/components/knowledge/FaqsPanel";
import { SearchBanner } from "@/components/knowledge/SearchBanner";
import { SearchTester } from "@/components/knowledge/SearchTester";

type Tab = "documents" | "faqs" | "test";

export default function KnowledgePage() {
  const { t } = useTranslation();
  const me = useMe();
  const [tab, setTab] = useState<Tab>("documents");
  const canEdit = useCanEdit();
  const docsQuery = useDocuments();
  const faqsQuery = useFaqs();
  const docs = docsQuery.data?.documents;
  const search = docsQuery.data?.search;
  const faqs = faqsQuery.data;

  // Not searchable yet: documents with text whose index isn't ready, and FAQs.
  const unindexed =
    (docs ?? []).filter((d) => d.status === "ready" && d.index.status !== "ready").length + (faqs ?? []).filter((f) => f.index.status !== "ready").length;

  // count: a number, "loading" (skeleton), or null (this tab has no count).
  const tabs: { key: Tab; icon: typeof IconFile; count: number | "loading" | null }[] = [
    { key: "documents", icon: IconFile, count: docs?.length ?? "loading" },
    { key: "faqs", icon: IconHelp, count: faqs?.length ?? "loading" },
    { key: "test", icon: IconSearch, count: null },
  ];

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-8">
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight">{t("knowledge.title")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">{t("knowledge.subtitle")}</p>
      </header>

      {me && !canEdit && (
        <p className="mb-5 flex items-center gap-2 rounded-xl bg-surface-2 px-4 py-3 text-sm text-muted">
          <IconShield width={16} height={16} /> {t("knowledge.readOnly")}
        </p>
      )}

      {search && <SearchBanner enabled={search.enabled} unindexed={unindexed} canEdit={canEdit} />}

      <div role="tablist" className="mb-5 inline-flex rounded-xl bg-surface-2 p-1">
        {tabs.map(({ key, icon: I, count }) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${tab === key ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}
          >
            <I width={16} height={16} />
            {t(`knowledge.tabs.${key}`)}
            {count === "loading" ? (
              <Skeleton className="h-4 w-5 rounded-full" />
            ) : (
              count !== null && <span className="rounded-full bg-brand-50 px-1.5 text-xs font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-300">{count}</span>
            )}
          </button>
        ))}
      </div>

      {tab === "documents" ? (
        <TabBody error={docsQuery.error}>{docs && <DocumentsPanel docs={docs} canEdit={canEdit} searchEnabled={!!search?.enabled} />}</TabBody>
      ) : tab === "faqs" ? (
        <TabBody error={faqsQuery.error}>{faqs && <FaqsPanel faqs={faqs} canEdit={canEdit} searchEnabled={!!search?.enabled} />}</TabBody>
      ) : (
        <TabBody error={docsQuery.error ?? faqsQuery.error}>{docs && faqs && <SearchTester enabled={!!search?.enabled} empty={docs.length + faqs.length === 0} />}</TabBody>
      )}
    </main>
  );
}

/** A tab's content: its error, a skeleton while its data loads, or the panel itself. */
function TabBody({ error, children }: { error: unknown; children: ReactNode }) {
  const apiErrors = useApiErrors();
  if (error) return <ErrorBox>{apiErrors.message(error)}</ErrorBox>;
  return children || <SkeletonRows />;
}
