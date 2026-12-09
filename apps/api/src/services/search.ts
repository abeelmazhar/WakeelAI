/**
 * Day 9: SEMANTIC SEARCH over a business's knowledge: the "R" (retrieval) in RAG.
 *
 *   question ──embedQuery──► 768 numbers ──$vectorSearch (only THIS business)──► closest chunks
 *
 * Keyword search looks for the same WORDS. Semantic search looks for the same
 * MEANING: "how much is an implant?" finds "Dental implant with crown: 5,500
 * SAR", and so does "كم سعر زراعة الأسنان؟", because the question and the chunk
 * were turned into vectors by the same model, and vectors that mean similar
 * things point in similar directions.
 *
 * Tenant isolation happens INSIDE the vector search (`filter: { businessId }`),
 * not after it: Atlas only ranks this business's chunks, so another business's
 * text can never appear, and can never push this business's chunks out of the
 * top results either.
 */
import { ObjectId } from "mongodb";
import { SEARCH_MIN_SCORE, type SearchHit } from "@wakeel/shared";
import { collections } from "../db/collections.js";
import { VECTOR_INDEX_NAME } from "../db/vectorIndex.js";
import { embeddings } from "./embeddings.js";

export interface SearchOptions {
  limit?: number;
}

/**
 * The `limit` chunks of `businessId` closest in meaning to `query`, best first.
 * Every hit says how close it is (score) and whether it is close enough to
 * answer from (relevant). Throws if embeddings are off (callers check first).
 */
export async function searchKnowledge(businessId: ObjectId, query: string, { limit = 5 }: SearchOptions = {}): Promise<SearchHit[]> {
  if (!embeddings) throw new Error("searchKnowledge called while embeddings are off");
  const { chunks } = await collections();

  // 1. The question becomes a vector, with the "query" task type (Gemini makes
  //    question vectors and document vectors that match each other well).
  const queryVector = await embeddings.embedQuery(query);

  // 2. Ask the vector index for the closest chunks of this business only.
  const rows = await chunks
    .aggregate<Omit<SearchHit, "relevant" | "sourceId"> & { sourceId: ObjectId; model: string }>([
      {
        $vectorSearch: {
          index: VECTOR_INDEX_NAME,
          path: "embedding",
          queryVector,
          // HNSW is APPROXIMATE: it looks at `numCandidates` neighbours and
          // returns the best `limit`. More candidates = more accurate, slower.
          // 20× the limit (at least 100) is the usual advice.
          numCandidates: Math.max(100, limit * 20),
          limit: limit * 2, // a little extra, in case some chunks are from an old model (below)
          filter: { businessId }, // ← tenant isolation, inside the index
        },
      },
      // Chunks made by a different embedding model live in a different "space":
      // their scores mean nothing against this question's vector. Skip them
      // (they show as "not searchable yet" in the dashboard until re-indexed).
      { $match: { model: embeddings.model } },
      { $limit: limit },
      {
        $project: {
          _id: 0,
          source: 1,
          sourceId: 1,
          sourceName: 1,
          page: 1,
          index: 1,
          text: 1,
          model: 1,
          score: { $meta: "vectorSearchScore" },
        },
      },
    ])
    .toArray();

  return rows.map(({ model: _model, sourceId, score, ...hit }) => ({
    ...hit,
    sourceId: sourceId.toHexString(),
    score: Math.round(score * 10000) / 10000,
    relevant: score >= SEARCH_MIN_SCORE,
  }));
}
