/**
 * Day 8: makes knowledge SEARCHABLE.
 *
 *   document text ──chunkPages──► chunks ──embedDocuments──► vectors ──► `chunks` collection
 *   FAQ            ─────────────► 1 chunk ─────────────────► vector  ──► `chunks` collection
 *
 * The Atlas vector index on `chunks.embedding` (scripts/create-vector-index.mts)
 * then finds the chunks closest in meaning to a question (Day 9).
 *
 * Indexing never makes an upload fail: if the embedding service is busy or
 * out of free quota, the document is saved with index.status "failed" and can
 * be retried later (button in the dashboard, or POST /api/knowledge/reindex).
 */
import { ObjectId, type Collection } from "mongodb";
import { AIConfigError, AIProviderError } from "@wakeel/ai";
import { collections, type ChunkDoc, type DocumentDoc, type FaqDoc, type IndexDoc } from "../db/collections.js";
import { CHUNKING, chunkPages, textForEmbedding, type TextChunk } from "./chunk.js";
import { embeddings } from "./embeddings.js";

/** Short, stable reason codes for the dashboard (the full message goes to the server log). */
function failureCode(err: unknown): string {
  if (err instanceof AIConfigError) return "embedding_config";
  if (err instanceof AIProviderError && err.upstreamStatus === 429) return "embedding_quota";
  return "embedding_failed";
}

/**
 * Embed the chunks, then REPLACE the source's old chunks with the new ones.
 * Embedding comes first: if it fails, the old chunks (if any) stay searchable.
 */
async function saveChunks(
  chunksCol: Collection<ChunkDoc>,
  source: { businessId: ObjectId; kind: ChunkDoc["source"]; id: ObjectId; name: string },
  pieces: (TextChunk | { index: number; page: null; text: string })[],
  chunking?: string,
): Promise<IndexDoc> {
  if (!embeddings) return { status: "off", chunkCount: 0 };
  try {
    const vectors = await embeddings.embedDocuments(pieces.map((p) => textForEmbedding(source.name, p.page, p.text)));
    const now = new Date();
    await chunksCol.deleteMany({ businessId: source.businessId, sourceId: source.id });
    if (pieces.length) {
      await chunksCol.insertMany(
        pieces.map((p, i) => ({
          _id: new ObjectId(),
          businessId: source.businessId, // ← tenant, also the vector-search filter
          source: source.kind,
          sourceId: source.id,
          sourceName: source.name,
          page: p.page,
          index: p.index,
          text: p.text,
          embedding: vectors[i],
          model: embeddings!.model,
          createdAt: now,
        })),
      );
    }
    return { status: "ready", chunkCount: pieces.length, model: embeddings.model, ...(chunking && { chunking }), indexedAt: now };
  } catch (err) {
    console.error(`[indexing] ${source.kind} ${source.id.toHexString()} failed:`, err instanceof Error ? err.message : err);
    return { status: "failed", chunkCount: 0, error: failureCode(err) };
  }
}

/** Chunk + embed one document, save its chunks, and record the result on the document. */
export async function indexDocument(doc: Pick<DocumentDoc, "_id" | "businessId" | "name" | "pages">): Promise<IndexDoc> {
  const { documents, chunks } = await collections();
  const index = await saveChunks(chunks, { businessId: doc.businessId, kind: "document", id: doc._id, name: doc.name }, chunkPages(doc.pages), CHUNKING);
  await documents.updateOne({ _id: doc._id, businessId: doc.businessId }, { $set: { index } });
  return index;
}

/** The text of an FAQ's single chunk: question and answer together, so either can match. */
export const faqChunkText = (f: Pick<FaqDoc, "question" | "answer">) => `${f.question}\n${f.answer}`;

export async function indexFaq(faq: Pick<FaqDoc, "_id" | "businessId" | "question" | "answer">): Promise<IndexDoc> {
  const { faqs, chunks } = await collections();
  const index = await saveChunks(chunks, { businessId: faq.businessId, kind: "faq", id: faq._id, name: faq.question }, [
    { index: 0, page: null, text: faqChunkText(faq) },
  ]);
  await faqs.updateOne({ _id: faq._id, businessId: faq.businessId }, { $set: { index } });
  return index;
}

/** Delete a document's or FAQ's chunks (when it is deleted). */
export async function removeChunks(businessId: ObjectId, sourceId: ObjectId): Promise<void> {
  const { chunks } = await collections();
  await chunks.deleteMany({ businessId, sourceId });
}

/**
 * Not searchable yet: never indexed (uploaded before Day 8), failed, made
 * while embeddings were off, or made by a DIFFERENT embedding model (vectors
 * of two models can't be compared, so switching model means re-indexing),
 * or (documents) chunked with another chunk size.
 */
function needsIndexFilter(kind: "document" | "faq") {
  const stale: object[] = [{ index: { $exists: false } }, { "index.status": { $ne: "ready" as const } }, { "index.model": { $ne: embeddings?.model } }];
  if (kind === "document") stale.push({ "index.chunking": { $ne: CHUNKING } });
  return { $or: stale };
}

export async function countUnindexed(businessId: ObjectId): Promise<number> {
  if (!embeddings) return 0;
  const { documents, faqs } = await collections();
  const [d, f] = await Promise.all([
    documents.countDocuments({ businessId, ...needsIndexFilter("document"), status: "ready" }),
    faqs.countDocuments({ businessId, ...needsIndexFilter("faq") }),
  ]);
  return d + f;
}

/**
 * Index up to `limit` items that need it, one by one (gentle on the free
 * embedding quota, and short enough for one serverless request). The caller
 * repeats while `remaining` > 0.
 */
export async function reindexPending(businessId: ObjectId, limit = 10): Promise<{ indexed: number; failed: number; remaining: number }> {
  const { documents, faqs } = await collections();
  let indexed = 0;
  let failed = 0;
  const docs = await documents.find({ businessId, ...needsIndexFilter("document"), status: "ready" }, { projection: { name: 1, pages: 1, businessId: 1 } }).limit(limit).toArray();
  for (const d of docs) (await indexDocument(d)).status === "ready" ? indexed++ : failed++;
  if (docs.length < limit) {
    const list = await faqs.find({ businessId, ...needsIndexFilter("faq") }).limit(limit - docs.length).toArray();
    for (const f of list) (await indexFaq(f)).status === "ready" ? indexed++ : failed++;
  }
  // Items that just failed still "need indexing"; don't count them as remaining
  // work for THIS run, or the dashboard would loop forever on a quota error.
  const remaining = failed > 0 ? 0 : await countUnindexed(businessId);
  return { indexed, failed, remaining };
}
