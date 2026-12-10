"use client";
/**
 * Knowledge base: documents, FAQs, re-indexing and "Test search".
 *
 * Every change updates the cached list itself (setQueryData) with what the
 * API returned, so the screen changes at once without loading the list again.
 */
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type {
  ChunksResponse,
  DocumentResponse,
  DocumentsResponse,
  Faq,
  FaqInput,
  FaqResponse,
  FaqsResponse,
  KnowledgeDocument,
  KnowledgeDocumentDetail,
  ReindexResponse,
  SearchResponse,
} from "@wakeel/shared";
import { api } from "@/lib/api";
import { keys } from "./keys";

const DOCS = "/api/knowledge/documents";
const FAQS = "/api/knowledge/faqs";

// ── Reading ───────────────────────────────────────────────────

/** The document list + whether search is on for this server. */
export function useDocuments() {
  return useQuery({ queryKey: keys.documents, queryFn: () => api<DocumentsResponse>(DOCS) });
}

export function useFaqs() {
  return useQuery({ queryKey: keys.faqs, queryFn: () => api<FaqsResponse>(FAQS), select: (r) => r.faqs });
}

/** One document WITH its text (only loaded when you open it). */
export function useDocument(id: string) {
  return useQuery({ queryKey: keys.document(id), queryFn: () => api<DocumentResponse>(`${DOCS}/${id}`), select: (r) => r.document });
}

/** Its chunks: `enabled: false` until the Chunks tab is opened. */
export function useChunks(id: string, enabled: boolean) {
  return useQuery({ queryKey: keys.chunks(id), queryFn: () => api<ChunksResponse>(`${DOCS}/${id}/chunks`), enabled });
}

// ── Cache helpers ─────────────────────────────────────────────

function setDocs(qc: QueryClient, fn: (docs: KnowledgeDocument[]) => KnowledgeDocument[]) {
  qc.setQueryData<DocumentsResponse>(keys.documents, (old) => old && { ...old, documents: fn(old.documents) });
}
function setFaqs(qc: QueryClient, fn: (faqs: Faq[]) => Faq[]) {
  qc.setQueryData<FaqsResponse>(keys.faqs, (old) => old && { ...old, faqs: fn(old.faqs) });
}
/** The API returns a document with its text; the list never holds the text. */
function listItem({ pages: _pages, ...doc }: KnowledgeDocumentDetail): KnowledgeDocument {
  return doc;
}

// ── Documents ─────────────────────────────────────────────────

export function useUploadDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api<DocumentResponse>(DOCS, { method: "POST", body: form });
    },
    onSuccess: ({ document }) => setDocs(qc, (d) => [listItem(document), ...d]),
  });
}

export function useReindexDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<DocumentResponse>(`${DOCS}/${id}/reindex`, { method: "POST" }),
    // Show "indexing…" at once (optimistic), then the real result.
    onMutate: (id) => setDocs(qc, (d) => d.map((x) => (x.id === id ? { ...x, index: { status: "pending", chunkCount: 0 } } : x))),
    onSuccess: ({ document }) => setDocs(qc, (d) => d.map((x) => (x.id === document.id ? listItem(document) : x))),
    onError: () => qc.invalidateQueries({ queryKey: keys.documents }), // undo the guess: reload the truth
  });
}

export function useDeleteDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`${DOCS}/${id}`, { method: "DELETE" }),
    onSuccess: (_, id) => {
      setDocs(qc, (d) => d.filter((x) => x.id !== id));
      qc.removeQueries({ queryKey: keys.document(id) });
    },
  });
}

// ── FAQs ──────────────────────────────────────────────────────

/** No id → add a new FAQ; with an id → save changes to it. */
export function useSaveFaq() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: FaqInput }) =>
      id ? api<FaqResponse>(`${FAQS}/${id}`, { method: "PUT", body: input }) : api<FaqResponse>(FAQS, { method: "POST", body: input }),
    onSuccess: ({ faq }, { id }) => setFaqs(qc, (all) => (id ? all.map((x) => (x.id === faq.id ? faq : x)) : [faq, ...all])),
  });
}

export function useDeleteFaq() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`${FAQS}/${id}`, { method: "DELETE" }),
    onSuccess: (_, id) => setFaqs(qc, (all) => all.filter((x) => x.id !== id)),
  });
}

// ── Search ────────────────────────────────────────────────────

/**
 * "Index now": the API indexes a few items per call (so no request runs too
 * long), so we call it until nothing is left. Returns how many failed.
 */
export function useReindexAll() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      let failed = 0;
      for (let round = 0; round < 20; round++) {
        const r = await api<ReindexResponse>("/api/knowledge/reindex", { method: "POST" });
        failed += r.failed;
        if (r.remaining === 0) break;
      }
      return { failed };
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["knowledge"] }), // documents AND FAQs changed
  });
}

/** "Test search" is a mutation, not a query: it runs when you press Search, not on page load. */
export function useSearch() {
  return useMutation({
    mutationFn: (query: string) => api<SearchResponse>("/api/knowledge/search", { method: "POST", body: { query, limit: 5 } }),
  });
}
