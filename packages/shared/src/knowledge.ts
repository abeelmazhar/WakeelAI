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

// ── Day 9: semantic search (the "R" in RAG) ──────────────────

export const SEARCH_MAX_RESULTS = 10;
/**
 * Below this score a chunk is "not about the question". Measured on the dental
 * sample with gemini-embedding-2 (docs/PROGRESS.md, Day 9): right answers
 * scored 0.82–0.89, unrelated questions (weather, capital of Japan) 0.75–0.78.
 * It is a ROUGH filter: a near-miss like "price of a heart transplant" still
 * scores ~0.82 against the price list. Saying "I don't know" for those is the
 * agent's job (Day 10), which reads the chunks and sees heart transplants
 * aren't there.
 */
export const SEARCH_MIN_SCORE = 0.8;

/** POST /api/knowledge/search body. */
export const searchSchema = z.object({
  query: z.string().trim().min(2).max(500),
  limit: z.number().int().min(1).max(SEARCH_MAX_RESULTS).default(5),
});
export type SearchInput = z.input<typeof searchSchema>;

/** One chunk found by the search: where it came from, and how close it is in meaning. */
export interface SearchHit {
  source: "document" | "faq";
  sourceId: string;
  sourceName: string; // the file name, or the FAQ's question
  page: number | null; // PDF page; null for FAQs
  index: number; // position of the chunk inside its source
  text: string;
  /** Atlas vectorSearchScore for cosine: (1 + cosine) / 2, so 0..1, higher = closer. */
  score: number;
  /** score ≥ SEARCH_MIN_SCORE: close enough to answer from (the Day 10 agent uses only these). */
  relevant: boolean;
}

export interface SearchResponse {
  query: string;
  results: SearchHit[];
  model: string | null;
  tookMs: number;
}
