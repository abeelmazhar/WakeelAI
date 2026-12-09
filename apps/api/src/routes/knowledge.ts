/**
 * /api/knowledge — what the AI agent will know about the business (Day 7).
 *
 *   GET    /api/knowledge/documents           list (no text)                any role
 *   POST   /api/knowledge/documents           upload PDF/DOCX/TXT (multipart) owner, manager
 *   GET    /api/knowledge/documents/:id       one document + extracted text  any role
 *   GET    /api/knowledge/documents/:id/file  download the original file     any role
 *   DELETE /api/knowledge/documents/:id       delete (also from Cloudinary)  owner, manager
 *   GET    /api/knowledge/documents/:id/chunks   its chunks (Day 8)          any role
 *   POST   /api/knowledge/documents/:id/reindex  index it again (Day 8)      owner, manager
 *   POST   /api/knowledge/reindex             index what isn't yet (Day 8)  owner, manager
 *   POST   /api/knowledge/search              closest chunks to a question (Day 9) any role
 *
 *   GET    /api/knowledge/faqs                list                          any role
 *   POST   /api/knowledge/faqs                add                           owner, manager
 *   PUT    /api/knowledge/faqs/:id            edit                          owner, manager
 *   DELETE /api/knowledge/faqs/:id            delete                        owner, manager
 *
 * The upload journey:
 *   multer reads the multipart body into memory (max 4 MB)
 *   → check the real file type from its bytes
 *   → fingerprint it (SHA-256) to refuse duplicates
 *   → extract the text (fail BEFORE storing anything)
 *   → store the original in Cloudinary → save the record in MongoDB
 *   → (Day 8) chunks + embeddings → `chunks` collection (never fails the upload).
 *
 * Tenant rule as always: every query filters by req.auth.businessId, and a
 * document of another business answers 404 (we don't confirm it exists).
 */
import { createHash } from "node:crypto";
import { Router, type RequestHandler } from "express";
import multer from "multer";
import { MongoServerError, ObjectId } from "mongodb";
import {
  faqSchema,
  MAX_DOC_BYTES,
  MAX_DOCUMENTS,
  MAX_FAQS,
  type ChunksResponse,
  type DocKind,
  type DocumentResponse,
  type DocumentsResponse,
  type FaqInput,
  type FaqResponse,
  type FaqsResponse,
  type ReindexResponse,
  searchSchema,
  type SearchInput,
  type SearchResponse,
} from "@wakeel/shared";
import { collections, type DocumentDoc, type FaqDoc } from "../db/collections.js";
import { AppError, notFound } from "../lib/errors.js";
import { toFaq, toKnowledgeDocument, toKnowledgeDocumentDetail } from "../lib/present.js";
import { authOf, requireAuth, requireRole, sameOrigin } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { deleteFile, isStorageConfigured, signedDownloadUrl, uploadRaw } from "../services/cloudinary.js";
import { embeddings } from "../services/embeddings.js";
import { detectDocKind, extractText } from "../services/extract.js";
import { indexDocument, indexFaq, reindexPending, removeChunks } from "../services/indexing.js";
import { searchKnowledge } from "../services/search.js";

export const knowledgeRouter = Router();
knowledgeRouter.use(sameOrigin, requireAuth);
const canEdit = requireRole("owner", "manager");

const MIME: Record<DocKind, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain; charset=utf-8",
};

/** "507f…" → ObjectId, or a 404 (a malformed id can't exist, so "not found" is the honest answer). */
function idParam(raw: unknown, what: string): ObjectId {
  const id = String(raw);
  if (!ObjectId.isValid(id)) throw notFound(what);
  return new ObjectId(id);
}

// ── Upload middleware ─────────────────────────────────────────

/**
 * multer = the standard Express middleware for multipart/form-data (the format
 * browsers use for <input type="file">). memoryStorage keeps the file in a
 * Buffer: fine for 4 MB, and serverless functions have no lasting disk anyway.
 */
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_DOC_BYTES, files: 1, fields: 5 } });

/** Run multer, and turn its errors into our normal JSON errors. */
const receiveFile: RequestHandler = (req, res, next) => {
  upload.single("file")(req, res, (err: unknown) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") return next(new AppError(413, "payload_too_large", "The file is too large", { maxBytes: MAX_DOC_BYTES }));
      return next(new AppError(400, "bad_upload", "Send one file in the field \"file\""));
    }
    next(err);
  });
};

/**
 * Browsers send the file name as UTF-8 bytes, but the multipart parser reads
 * it as Latin-1, so "قائمة.pdf" arrives as "Ù‚Ø§Ø¦Ù…Ø©.pdf". Re-decode it.
 * Then strip anything path-like and keep it reasonably short.
 */
function cleanFileName(raw: string): string {
  const utf8 = Buffer.from(raw, "latin1").toString("utf8");
  const name = (utf8.includes("�") ? raw : utf8).split(/[\\/]/).pop() ?? "file";
  return name.replace(/[\u0000-\u001F]/g, "").trim().slice(0, 200) || "file";
}

// ── Documents ─────────────────────────────────────────────────

knowledgeRouter.get("/documents", async (req, res) => {
  const { businessId } = authOf(req);
  const { documents } = await collections();
  const list = await documents
    .find({ businessId }, { projection: { pages: 0 } }) // ← no text in the list
    .sort({ createdAt: -1 })
    .limit(MAX_DOCUMENTS)
    .toArray();
  res.json({
    documents: list.map(toKnowledgeDocument),
    limits: { maxDocuments: MAX_DOCUMENTS, maxBytes: MAX_DOC_BYTES },
    search: { enabled: !!embeddings, model: embeddings?.model ?? null },
  } satisfies DocumentsResponse);
});

knowledgeRouter.post("/documents", canEdit, receiveFile, async (req, res) => {
  const file = req.file;
  if (!file || file.size === 0) throw new AppError(400, "no_file", "Choose a file to upload");
  const { businessId, userId } = authOf(req);
  const name = cleanFileName(file.originalname);

  // 1. What is it really? (bytes, not the name or the browser's content-type)
  const kind = detectDocKind(file.buffer, name);
  if (!kind) throw new AppError(415, "unsupported_file", "Upload a PDF, Word (.docx) or text (.txt) file");

  const { documents, users } = await collections();
  if ((await documents.countDocuments({ businessId })) >= MAX_DOCUMENTS) {
    throw new AppError(409, "too_many_documents", `You can upload up to ${MAX_DOCUMENTS} documents`, { max: MAX_DOCUMENTS });
  }

  // 2. Same bytes = same fingerprint. Uploading the same file twice adds nothing.
  const sha256 = createHash("sha256").update(file.buffer).digest("hex");
  const twin = await documents.findOne({ businessId, sha256 }, { projection: { name: 1 } });
  if (twin) throw new AppError(409, "duplicate_document", `This file is already uploaded as "${twin.name}"`, { name: twin.name });

  // 3. Extract the text first: if the file is broken we stop before storing anything.
  const { pages, charCount, truncated } = await extractText(file.buffer, kind);

  // 4. Keep the original in Cloudinary (if configured), under the business's folder.
  const _id = new ObjectId();
  const ext = kind === "txt" ? (name.toLowerCase().endsWith(".md") ? "md" : "txt") : kind;
  const stored = isStorageConfigured() ? await uploadRaw(file.buffer, MIME[kind], `wakeel/${businessId.toHexString()}/docs/${_id.toHexString()}.${ext}`) : null;

  const user = await users.findOne({ _id: userId, businessId }, { projection: { name: 1 } });
  const doc: DocumentDoc = {
    _id,
    businessId, // ← always the caller's business
    name,
    kind,
    mimeType: MIME[kind],
    size: file.size,
    sha256,
    pages,
    pageCount: pages.length,
    charCount,
    truncated,
    status: charCount > 0 ? "ready" : "no_text",
    ...(stored && { file: { publicId: stored.publicId, resourceType: "raw" as const } }),
    uploadedBy: userId,
    uploadedByName: user?.name ?? "",
    createdAt: new Date(),
  };
  try {
    await documents.insertOne(doc);
  } catch (err) {
    // Two uploads of the same file at the same moment: the unique index stops the second.
    if (stored) await deleteFile(stored.publicId, "raw").catch(() => undefined);
    if (err instanceof MongoServerError && err.code === 11000) throw new AppError(409, "duplicate_document", "This file is already uploaded");
    throw err;
  }
  // 5. Day 8: chunks + embeddings, so the AI can search it. Never fails the upload.
  if (doc.status === "ready") doc.index = await indexDocument(doc);
  res.status(201).json({ document: toKnowledgeDocumentDetail(doc) } satisfies DocumentResponse);
});

knowledgeRouter.get("/documents/:id", async (req, res) => {
  const { businessId } = authOf(req);
  const { documents } = await collections();
  const doc = await documents.findOne({ _id: idParam(req.params.id, "Document"), businessId });
  if (!doc) throw notFound("Document");
  res.json({ document: toKnowledgeDocumentDetail(doc) } satisfies DocumentResponse);
});

/**
 * Download the original. The API fetches it from Cloudinary with a 5-minute
 * signed link and passes it on, so the storage URL is never shown and the
 * login check above really protects the file.
 */
knowledgeRouter.get("/documents/:id/file", async (req, res) => {
  const { businessId } = authOf(req);
  const { documents } = await collections();
  const doc = await documents.findOne({ _id: idParam(req.params.id, "Document"), businessId }, { projection: { pages: 0 } });
  if (!doc) throw notFound("Document");
  if (!doc.file) throw new AppError(404, "file_not_stored", "The original file was not kept for this document");

  const upstream = await fetch(signedDownloadUrl(doc.file.publicId, doc.file.resourceType));
  if (!upstream.ok) throw new AppError(502, "storage_error", "The file storage service failed. Please try again.");
  const bytes = Buffer.from(await upstream.arrayBuffer());
  // filename* = the UTF-8 name (Arabic works); filename = an ASCII fallback for old clients.
  const ascii = doc.name.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "");
  res
    .set("Content-Type", doc.mimeType)
    .set("Content-Disposition", `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(doc.name)}`)
    .set("Cache-Control", "private, no-store")
    .send(bytes);
});

knowledgeRouter.delete("/documents/:id", canEdit, async (req, res) => {
  const { businessId } = authOf(req);
  const { documents } = await collections();
  const doc = await documents.findOne({ _id: idParam(req.params.id, "Document"), businessId }, { projection: { file: 1 } });
  if (!doc) throw notFound("Document");
  if (doc.file) await deleteFile(doc.file.publicId, doc.file.resourceType); // storage first: no orphan files
  await removeChunks(businessId, doc._id); // Day 8: the AI must stop finding it
  await documents.deleteOne({ _id: doc._id, businessId });
  res.status(204).end();
});

/**
 * Day 8: the chunks of one document, to SEE what the AI will search: each
 * chunk's text, page, and the first numbers of its vector.
 */
knowledgeRouter.get("/documents/:id/chunks", async (req, res) => {
  const { businessId } = authOf(req);
  const { documents, chunks } = await collections();
  const doc = await documents.findOne({ _id: idParam(req.params.id, "Document"), businessId }, { projection: { index: 1 } });
  if (!doc) throw notFound("Document");
  const list = await chunks
    .aggregate<{ index: number; page: number | null; text: string; dimensions: number; preview: number[] }>([
      { $match: { businessId, sourceId: doc._id } },
      { $sort: { index: 1 } },
      // Don't send 768 numbers per chunk: just how many, and the first 6.
      { $project: { _id: 0, index: 1, page: 1, text: 1, dimensions: { $size: "$embedding" }, preview: { $slice: ["$embedding", 6] } } },
    ])
    .toArray();
  res.json({
    chunks: list.map((c) => ({ ...c, charCount: c.text.length, preview: c.preview.map((n) => Math.round(n * 10000) / 10000) })),
    model: doc.index?.model ?? null,
  } satisfies ChunksResponse);
});

/** Day 8: index one document again (after a failure, or after changing the embedding model). */
knowledgeRouter.post("/documents/:id/reindex", canEdit, async (req, res) => {
  const { businessId } = authOf(req);
  if (!embeddings) throw new AppError(503, "embeddings_off", "Search is not configured on this server");
  const { documents } = await collections();
  const doc = await documents.findOne({ _id: idParam(req.params.id, "Document"), businessId });
  if (!doc) throw notFound("Document");
  if (doc.status === "ready") doc.index = await indexDocument(doc);
  res.json({ document: toKnowledgeDocumentDetail(doc) } satisfies DocumentResponse);
});

/** Day 8: index everything that isn't searchable yet (old uploads, failures), a few per call. */
knowledgeRouter.post("/reindex", canEdit, async (req, res) => {
  const { businessId } = authOf(req);
  if (!embeddings) throw new AppError(503, "embeddings_off", "Search is not configured on this server");
  res.json((await reindexPending(businessId)) satisfies ReindexResponse);
});

/**
 * Day 9: semantic search. Returns the chunks (documents AND FAQs) of the
 * caller's business closest in meaning to the question, each with its file
 * name, page and score. The Day 10 agent calls searchKnowledge() directly;
 * this endpoint lets the dashboard (and tests) see what the agent would get.
 * POST, not GET: the question goes in the body, not in URLs and server logs.
 */
knowledgeRouter.post("/search", validate(searchSchema), async (req, res) => {
  const { businessId } = authOf(req);
  if (!embeddings) throw new AppError(503, "embeddings_off", "Search is not configured on this server");
  const { query, limit } = req.body as Required<SearchInput>;
  const started = Date.now();
  const results = await searchKnowledge(businessId, query, { limit });
  res.json({ query, results, model: embeddings.model, tookMs: Date.now() - started } satisfies SearchResponse);
});

// ── FAQs ──────────────────────────────────────────────────────

knowledgeRouter.get("/faqs", async (req, res) => {
  const { businessId } = authOf(req);
  const { faqs } = await collections();
  const list = await faqs.find({ businessId }).sort({ createdAt: -1 }).limit(MAX_FAQS).toArray();
  res.json({ faqs: list.map(toFaq), limits: { maxFaqs: MAX_FAQS } } satisfies FaqsResponse);
});

knowledgeRouter.post("/faqs", canEdit, validate(faqSchema), async (req, res) => {
  const { businessId, userId } = authOf(req);
  const input = req.body as FaqInput;
  const { faqs } = await collections();
  if ((await faqs.countDocuments({ businessId })) >= MAX_FAQS) {
    throw new AppError(409, "too_many_faqs", `You can add up to ${MAX_FAQS} FAQs`, { max: MAX_FAQS });
  }
  const now = new Date();
  const faq: FaqDoc = { _id: new ObjectId(), businessId, question: input.question, answer: input.answer, createdBy: userId, createdAt: now, updatedAt: now };
  await faqs.insertOne(faq);
  faq.index = await indexFaq(faq); // Day 8
  res.status(201).json({ faq: toFaq(faq) } satisfies FaqResponse);
});

knowledgeRouter.put("/faqs/:id", canEdit, validate(faqSchema), async (req, res) => {
  const { businessId } = authOf(req);
  const input = req.body as FaqInput;
  const { faqs } = await collections();
  const updated = await faqs.findOneAndUpdate(
    { _id: idParam(req.params.id, "FAQ"), businessId }, // ← _id AND businessId
    { $set: { question: input.question, answer: input.answer, updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!updated) throw notFound("FAQ");
  updated.index = await indexFaq(updated); // Day 8: new text → new vector
  res.json({ faq: toFaq(updated) } satisfies FaqResponse);
});

knowledgeRouter.delete("/faqs/:id", canEdit, async (req, res) => {
  const { businessId } = authOf(req);
  const { faqs } = await collections();
  const id = idParam(req.params.id, "FAQ");
  const { deletedCount } = await faqs.deleteOne({ _id: id, businessId });
  if (!deletedCount) throw notFound("FAQ");
  await removeChunks(businessId, id); // Day 8
  res.status(204).end();
});
