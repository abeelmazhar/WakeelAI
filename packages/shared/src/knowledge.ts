/**
 * Day 7: the knowledge base. What the AI agent will know about a business.
 *
 * Two kinds of knowledge:
 *  1. DOCUMENTS: files the business already has (price list PDF, policies in
 *     Word, a text file of FAQs). We keep the file AND its extracted text.
 *  2. FAQs: short question/answer pairs typed in the dashboard, for the
 *     things customers ask most ("Do you take Tawuniya insurance?").
 *
 * Day 8 cuts this text into chunks and turns them into embeddings (vectors);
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
}

export interface DocumentPage {
  page: number; // 1-based
  text: string;
}

/** One document WITH its extracted text, page by page. */
export interface KnowledgeDocumentDetail extends KnowledgeDocument {
  pages: DocumentPage[];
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
}

// ── Responses ─────────────────────────────────────────────────

export interface DocumentsResponse {
  documents: KnowledgeDocument[];
  limits: { maxDocuments: number; maxBytes: number };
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
