/**
 * Day 8: creates (or updates) the Atlas vector search index on `chunks`.
 * Run once per database, and again after changing EMBEDDING_DIMENSIONS:
 *
 *   npm run db:vector-index -w @wakeel/api
 *
 * Same result as creating it by hand in the Atlas website (Atlas Search →
 * Create Search Index → Atlas Vector Search → JSON editor) with the JSON this
 * script prints. Waits until Atlas says the index can be queried.
 */
import { collections } from "../src/db/collections.js";
import { getDb } from "../src/db/mongo.js";
import { VECTOR_INDEX_NAME, vectorIndexDefinition } from "../src/db/vectorIndex.js";
import { env } from "../src/config/env.js";

const db = await getDb();
await collections(); // makes sure the normal indexes exist too
if (!(await db.listCollections({ name: "chunks" }).hasNext())) await db.createCollection("chunks");
const chunks = db.collection("chunks");

const definition = vectorIndexDefinition(env.EMBEDDING_DIMENSIONS);
console.log(`Database "${env.MONGODB_DB}", collection "chunks", index "${VECTOR_INDEX_NAME}":`);
console.log(JSON.stringify(definition, null, 2));

const [existing] = await chunks.listSearchIndexes(VECTOR_INDEX_NAME).toArray();
if (!existing) {
  await chunks.createSearchIndex({ name: VECTOR_INDEX_NAME, type: "vectorSearch", definition });
  console.log("\nCreated. Building…");
} else if (JSON.stringify(existing.latestDefinition) !== JSON.stringify(definition)) {
  await chunks.updateSearchIndex(VECTOR_INDEX_NAME, definition);
  console.log("\nDefinition changed: updated. Rebuilding…");
} else {
  console.log("\nAlready exists with this definition.");
}

// Atlas builds the index in the background; wait until it's queryable.
const started = Date.now();
for (;;) {
  const [idx] = await chunks.listSearchIndexes(VECTOR_INDEX_NAME).toArray();
  if (idx?.queryable && idx.status === "READY") {
    console.log(`✅ Ready (status ${idx.status}) after ${Math.round((Date.now() - started) / 1000)} s`);
    break;
  }
  if (Date.now() - started > 180_000) {
    console.log(`Still building (status ${idx?.status}). Check Atlas → Atlas Search; it will finish on its own.`);
    break;
  }
  await new Promise((r) => setTimeout(r, 3000));
}
process.exit(0);
