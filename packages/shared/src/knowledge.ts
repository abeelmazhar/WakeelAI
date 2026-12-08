/**
 * Day 7: the knowledge base. What the AI agent will know about a business.
 *
 * Two kinds of knowledge:
 *  1. DOCUMENTS: files the business already has (price list PDF, policies in
 *     Word, a text file of FAQs). We keep the file AND its extracted text.
 *  2. FAQs: short question/answer pairs typed in the dashboard, for the
 *     things customers ask most ("Do you take Tawuniya insurance?").
 *
 * Day 8 (done) cuts this text into chunks and turns them into embeddings (vectors);
 * Day 9 searches them; Day 10 the agent answers from them with citations.
 */
import { z } from "zod";

export const DOC_KINDS = ["pdf", "docx", "txt"] as const;
export type DocKind = (typeof DOC_KINDS)[number];

/** File extensions the upload box accepts (the API checks the real bytes anyway). */
export const DOC_ACCEPT = ".pdf,.docx,.txt,.md";

// Limits. 4 MB because Vercel's serverless functions accept at most 4.5 MB per request.
export const MAX_DOC_BYTES = 4 * 1024 * 1024;
export const MAX_DOCUMENTS = 50;
export const MAX_FAQS = 200;

/** A document in the list (WITHOUT its text, so the list stays small and fast). */
export interface KnowledgeDocument {
  id: string;
  name: string; // original file name, e.g. "price-list.pdf" or "قائمة الأسعار.pdf"
  kind: DocKind;
  size: number; // bytes
  pageCount: number;
  charCount: number;
  /** ready = text extracted; no_text = nothing readable (e.g. a scanned PDF, needs OCR). */
  status: "ready" | "no_text";
  truncated: boolean; // very long files: only the first part is kept
  stored: boolean; // the original file is kept in cloud storage (downloadable)
  uploadedBy: string; // name of the team member
  createdAt: string;
  /** Day 8: is the text cut into chunks with embeddings, so the AI can search it? */
  index: IndexInfo;
}

export interface DocumentPage {
  page: number; // 1-based
  text: string;
}

/** One document WITH its extracted text, page by page. */
export interface KnowledgeDocumentDetail extends KnowledgeDocument {
  pages: DocumentPage[];
}

// ── Day 8: search index (chunks + embeddings) ────────────────

/**
 * pending = not indexed yet (e.g. uploaded before Day 8)
 * ready   = chunks with embeddings are saved, the AI can search it
 * failed  = the embedding service failed (busy, quota); can be retried
 * off     = no embedding service is configured on this server
 */
export const INDEX_STATUSES = ["pending", "ready", "failed", "off"] as const;
export type IndexStatus = (typeof INDEX_STATUSES)[number];

export interface IndexInfo {
  status: IndexStatus;
  chunkCount: number;
  /** Machine-readable reason when status is "failed" (e.g. "embedding_quota"). */
  error?: string;
  indexedAt?: string;
}

/** One chunk as shown in the dashboard: its text and a peek at its vector. */
export interface KnowledgeChunk {
  index: number; // 0-based position in the document
  page: number | null; // null for FAQs
  text: string;
  charCount: number;
  dimensions: number; // how many numbers the embedding has (e.g. 768)
  preview: number[]; // the first few numbers of the embedding, for learning/debugging
}

export interface ChunksResponse {
  chunks: KnowledgeChunk[];
  model: string | null;
}

/** POST /api/knowledge/reindex: indexes what is missing, a few items per call. */
export interface ReindexResponse {
  indexed: number;
  failed: number;
  remaining: number; // call again while this is > 0
}

// ── FAQs ──────────────────────────────────────────────────────

export const faqSchema = z.object({
  question: z.string().trim().min(3).max(300),
  answer: z.string().trim().min(1).max(3000),
});
export type FaqInput = z.infer<typeof faqSchema>;

export interface Faq {
  id: string;
  question: string;
  answer: string;
  createdAt: string;
  updatedAt: string;
  index: IndexInfo; // Day 8
}

// ── Responses ─────────────────────────────────────────────────

export interface DocumentsResponse {
  documents: KnowledgeDocument[];
  limits: { maxDocuments: number; maxBytes: number };
  /** Day 8: is an embedding service configured on this server? */
  search: { enabled: boolean; model: string | null };
}
export interface DocumentResponse {
  document: KnowledgeDocumentDetail;
}
export interface FaqsResponse {
  faqs: Faq[];
  limits: { maxFaqs: number };
}
export interface FaqResponse {
  faq: Faq;
}
