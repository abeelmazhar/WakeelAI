/**
 * Day 8: the Atlas VECTOR SEARCH index on `chunks`.
 *
 * A normal index (createIndex) sorts values so exact lookups are fast.
 * A vector index is different: it organises the embeddings in a graph (HNSW)
 * so Atlas can find the vectors CLOSEST to a question's vector, out of
 * thousands, without comparing against every one ("approximate nearest
 * neighbours"). It is an Atlas Search index, built by a separate search
 * process, so it is created with createSearchIndex (or in the Atlas website:
 * Atlas → Database → your cluster → Atlas Search → Create Search Index →
 * Atlas Vector Search → JSON editor) and takes a few seconds to build.
 *
 * Fields:
 *  - vector  embedding:  numDimensions must equal the model's vector length.
 *                        similarity "cosine": compare direction, not length.
 *  - filter  businessId: lets the search say "only this business's chunks"
 *                        BEFORE ranking: tenant isolation inside the index.
 *  - filter  source:     search only documents, or only FAQs, if needed.
 */
export const VECTOR_INDEX_NAME = "chunks_vector";

export function vectorIndexDefinition(numDimensions: number) {
  return {
    fields: [
      { type: "vector", path: "embedding", numDimensions, similarity: "cosine" },
      { type: "filter", path: "businessId" },
      { type: "filter", path: "source" },
    ],
  };
}
