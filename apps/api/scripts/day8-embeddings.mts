/**
 * Day 8 "done when" test: each document has chunks with embeddings saved in
 * Atlas, and the vector index finds them.
 *
 * Run with the API running (npm run dev):   npm run test:day8
 * Needs: GEMINI_API_KEY (free) and the vector index (npm run db:vector-index).
 *
 * Covers: the chunker (sizes, overlap, page borders, headings), upload →
 * chunks + 768-number vectors in the `chunks` collection, the chunks endpoint,
 * FAQs (add/edit/delete keep their one chunk in step), re-indexing old
 * documents, roles and tenant isolation, a REAL vector search in English and
 * Arabic (filtered by business), and delete removing the chunks.
 * Deletes everything it created at the end.
 */
import { readFileSync } from "node:fs";
import { ObjectId } from "mongodb";
import type { ChunksResponse, Faq, KnowledgeDocument } from "@wakeel/shared";
import { collections } from "../src/db/collections.js";
import { VECTOR_INDEX_NAME } from "../src/db/vectorIndex.js";
import { chunkPages, CHUNK_SIZE } from "../src/services/chunk.js";
import { deleteFile } from "../src/services/cloudinary.js";
import { embeddings } from "../src/services/embeddings.js";

const API = (process.env.TEST_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
const ORIGIN = "http://localhost:3000";
const run = Date.now().toString(36);
const created = { businessIds: [] as string[], emails: [] as string[] };
const guide = readFileSync(new URL("../../../samples/dental-clinic/smile-care-clinic-guide.pdf", import.meta.url));

class Browser {
  cookie = "";
  async call(method: string, path: string, body?: unknown) {
    const isForm = body instanceof FormData;
    const res = await fetch(API + path, {
      method,
      headers: { ...(isForm || body === undefined ? {} : { "content-type": "application/json" }), origin: ORIGIN, ...(this.cookie ? { cookie: this.cookie } : {}) },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) this.cookie = setCookie.split(";")[0];
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: res.status, json };
  }
  upload(bytes: Uint8Array, name: string) {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), name);
    return this.call("POST", "/api/knowledge/documents", form);
  }
}

let passed = 0;
let failed = 0;
function expect(name: string, ok: boolean, info?: unknown) {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok || info === undefined ? "" : `\n     got: ${JSON.stringify(info).slice(0, 400)}`}`);
}
const email = (who: string) => {
  const e = `${who}.${run}@wakeel.test`;
  created.emails.push(e);
  return e;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** What Day 9 will do: embed the question, ask the vector index for the closest chunks of ONE business. */
async function search(businessId: string, question: string, limit = 3) {
  const { chunks } = await collections();
  const vector = await embeddings!.embedQuery(question);
  return chunks
    .aggregate<{ text: string; page: number | null; source: string; score: number }>([
      {
        $vectorSearch: {
          index: VECTOR_INDEX_NAME,
          path: "embedding",
          queryVector: vector,
          numCandidates: 100, // look at the 100 nearest, return the best `limit`
          limit,
          filter: { businessId: new ObjectId(businessId) }, // ← tenant isolation INSIDE the search
        },
      },
      { $project: { _id: 0, text: 1, page: 1, source: 1, score: { $meta: "vectorSearchScore" } } },
    ])
    .toArray();
}

/** New chunks reach the search index a moment after insert: retry for a while. */
async function searchUntil(businessId: string, question: string, ok: (r: Awaited<ReturnType<typeof search>>) => boolean) {
  let results = await search(businessId, question);
  for (let i = 0; i < 15 && !ok(results); i++) {
    await sleep(2000);
    results = await search(businessId, question);
  }
  return results;
}

async function main() {
  const health = await (await fetch(`${API}/api/health`)).json();
  console.log(`Testing ${API}: embeddings ${health.embeddings?.provider} (${health.embeddings?.model}, ${health.embeddings?.dimensions} dims)\n`);
  if (!embeddings || health.embeddings?.provider === "none") throw new Error("Embeddings are off: set GEMINI_API_KEY in apps/api/.env and restart the API");

  // ── 1. The chunker (no network) ────────────────────────────
  const long = "Implants take three to six months. ".repeat(80); // one 2,800-char paragraph
  const c1 = chunkPages([{ page: 1, text: long }, { page: 2, text: "" }, { page: 3, text: "Prices\nCleaning: 300 SAR." }]);
  expect("Chunker: no chunk is longer than the chunk size", c1.every((c) => c.text.length <= CHUNK_SIZE), c1.map((c) => c.text.length));
  expect("Chunker: a long paragraph becomes several chunks", c1.filter((c) => c.page === 1).length >= 3, c1.length);
  expect("Chunker: neighbouring chunks overlap", c1[1].text.startsWith(c1[0].text.split("\n").pop()!.slice(0, 20)) || c1[0].text.slice(-30).split(". ").some((s) => s && c1[1].text.includes(s.trim())), [c1[0].text.slice(-60), c1[1].text.slice(0, 60)]);
  expect("Chunker: empty pages make no chunks, chunks keep their page", c1.every((c) => c.page !== 2) && c1.at(-1)?.page === 3, c1.map((c) => c.page));
  expect("Chunker: sentences are not cut in the middle", c1.filter((c) => c.page === 1).every((c) => c.text.trim().endsWith(".")), c1.map((c) => c.text.slice(-20)));
  const c2 = chunkPages([{ page: 1, text: "Intro line one. ".repeat(55) + "\nPrice list\n" + "Filling: 400 SAR. ".repeat(20) }]);
  expect("Chunker: a heading moves to the chunk with its text", c2.some((c) => c.text.startsWith("Price list") || c.text.includes("\nPrice list\nFilling")) && !c2.some((c) => c.text.endsWith("Price list")), c2.map((c) => c.text.slice(-30)));

  // ── 2. Setup: two businesses + a reviewer ──────────────────
  const PASS = "correct-horse-1";
  const ownerA = new Browser();
  const regA = await ownerA.call("POST", "/api/auth/register", { businessName: "Smile Care Dental", name: "Sara A", email: email("owner-a"), password: PASS });
  const bizA = regA.json?.business?.id;
  created.businessIds.push(bizA);
  const ownerB = new Browser();
  const regB = await ownerB.call("POST", "/api/auth/register", { businessName: "Riyadh Auto Parts", name: "Omar B", email: email("owner-b"), password: PASS });
  const bizB = regB.json?.business?.id;
  created.businessIds.push(bizB);
  const reviewerEmail = email("rev-a");
  await ownerA.call("POST", "/api/team", { name: "Ali Reviewer", email: reviewerEmail, role: "reviewer", password: PASS });
  const reviewer = new Browser();
  await reviewer.call("POST", "/api/auth/login", { email: reviewerEmail, password: PASS });

  // ── 3. Upload → chunks + embeddings ────────────────────────
  const t0 = Date.now();
  const up = await ownerA.upload(guide, "smile-care-clinic-guide.pdf");
  const doc = up.json?.document as KnowledgeDocument | undefined;
  expect("Upload works and the document is indexed (ready)", up.status === 201 && doc?.index.status === "ready", up.json?.document?.index ?? up.json);
  console.log(`     upload + extract + embed took ${Date.now() - t0} ms, ${doc?.index.chunkCount} chunks`);
  expect("The 6-page guide became 8+ chunks", (doc?.index.chunkCount ?? 0) >= 8, doc?.index);

  const { chunks } = await collections();
  const saved = await chunks.find({ sourceId: new ObjectId(doc!.id) }).sort({ index: 1 }).toArray();
  expect("Every chunk is saved in Atlas (count matches)", saved.length === doc?.index.chunkCount, saved.length);
  expect("Every chunk has a 768-number embedding", saved.length > 0 && saved.every((c) => c.embedding.length === 768), saved.map((c) => c.embedding.length));
  expect("Embeddings are normalised (length 1)", saved.every((c) => Math.abs(Math.hypot(...c.embedding) - 1) < 1e-3), saved.map((c) => Math.hypot(...c.embedding)));
  expect("Chunks carry business, source, model and file name", saved.every((c) => c.businessId.toHexString() === bizA && c.source === "document" && c.model === embeddings.model && c.sourceName === "smile-care-clinic-guide.pdf"), saved[0]);
  expect("Chunks cover all 6 pages, in order", JSON.stringify([...new Set(saved.map((c) => c.page))]) === "[1,2,3,4,5,6]", saved.map((c) => c.page));
  expect("Chunk text is the real text (Arabic too, phone number fixed)", saved.some((c) => c.text.includes("5,500 SAR")) && saved.some((c) => c.text.includes("011 555 0123") && c.page === 5), saved.filter((c) => c.page === 5).map((c) => c.text.slice(0, 80)));
  expect("Different chunks get different vectors", new Set(saved.map((c) => c.embedding.slice(0, 5).join())).size === saved.length);

  // ── 4. The chunks endpoint ─────────────────────────────────
  const view = await ownerA.call("GET", `/api/knowledge/documents/${doc!.id}/chunks`);
  const body = view.json as ChunksResponse;
  expect("GET chunks: text, page, 768 dims, a 6-number preview", view.status === 200 && body.chunks.length === saved.length && body.chunks.every((c) => c.dimensions === 768 && c.preview.length === 6) && body.model === embeddings.model, view.json);
  expect("GET chunks: sorted by position", body.chunks.every((c, i) => c.index === i));
  expect("Reviewers can look at chunks", (await reviewer.call("GET", `/api/knowledge/documents/${doc!.id}/chunks`)).status === 200);
  expect("Another business can't (404)", (await ownerB.call("GET", `/api/knowledge/documents/${doc!.id}/chunks`)).status === 404);
  const list = await ownerA.call("GET", "/api/knowledge/documents");
  expect("The list shows the index status and search is on", list.json?.documents?.[0]?.index?.status === "ready" && list.json?.search?.enabled === true, list.json?.search);

  // ── 5. FAQs keep exactly one chunk in step ─────────────────
  const faqRes = await ownerA.call("POST", "/api/knowledge/faqs", { question: "Do you accept Tawuniya insurance?", answer: "Yes, we accept Tawuniya and Bupa Arabia." });
  const faq = faqRes.json?.faq as Faq | undefined;
  expect("New FAQ is indexed", faqRes.status === 201 && faq?.index.status === "ready" && faq.index.chunkCount === 1, faqRes.json);
  const faqChunk = await chunks.findOne({ sourceId: new ObjectId(faq!.id) });
  expect("FAQ chunk holds question AND answer, source faq, no page", !!faqChunk && faqChunk.source === "faq" && faqChunk.page === null && faqChunk.text.includes("Tawuniya insurance?") && faqChunk.text.includes("Bupa"), faqChunk);
  const edit = await ownerA.call("PUT", `/api/knowledge/faqs/${faq!.id}`, { question: "Do you accept Tawuniya insurance?", answer: "Yes, Tawuniya, Bupa Arabia and MedGulf." });
  const afterEdit = await chunks.find({ sourceId: new ObjectId(faq!.id) }).toArray();
  expect("Editing an FAQ replaces its chunk (still one, new text)", edit.status === 200 && afterEdit.length === 1 && afterEdit[0].text.includes("MedGulf"), afterEdit.map((c) => c.text));

  // ── 6. Real vector search (what Day 9 builds on) ───────────
  const en = await searchUntil(bizA, "How much does a dental implant cost?", (r) => r[0]?.text.includes("5,500") ?? false);
  expect("Vector search (English): the implant price chunk ranks first", en[0]?.text.includes("5,500") && en[0]?.page === 2, en.map((r) => [r.page, r.score.toFixed(3), r.text.slice(0, 50)]));
  const ar = await search(bizA, "كم سعر زراعة الأسنان؟");
  expect("Vector search (Arabic question): an implant price chunk is in the top 3", ar.some((r) => r.text.includes("5500") || r.text.includes("5,500")), ar.map((r) => [r.page, r.score.toFixed(3), r.text.slice(0, 50)]));
  const cross = await search(bizA, "Where can I park my car?");
  expect("Vector search: a question in other words finds the parking chunk", cross.some((r) => /parking|مواقف/i.test(r.text)), cross.map((r) => r.text.slice(0, 50)));
  const faqHit = await searchUntil(bizA, "Is MedGulf insurance accepted?", (r) => r.some((x) => x.source === "faq"));
  expect("Vector search finds the FAQ too", faqHit.some((r) => r.source === "faq" && r.text.includes("MedGulf")), faqHit.map((r) => [r.source, r.text.slice(0, 40)]));
  const other = await search(bizB, "How much does a dental implant cost?");
  expect("Vector search filtered by another business returns nothing of A's", other.length === 0, other);

  // ── 7. Re-index: documents from before Day 8 ───────────────
  await chunks.deleteMany({ sourceId: new ObjectId(doc!.id) });
  const { documents } = await collections();
  await documents.updateOne({ _id: new ObjectId(doc!.id) }, { $unset: { index: "" } }); // looks like a Day 7 upload
  const pending = await ownerA.call("GET", "/api/knowledge/documents");
  expect("An old document shows as pending", pending.json?.documents?.[0]?.index?.status === "pending", pending.json?.documents?.[0]?.index);
  expect("Reviewers can't re-index (403)", (await reviewer.call("POST", "/api/knowledge/reindex")).status === 403);
  const bRe = await ownerB.call("POST", "/api/knowledge/reindex");
  expect("Business B's re-index doesn't touch A's documents", bRe.status === 200 && bRe.json?.indexed === 0 && (await chunks.countDocuments({ sourceId: new ObjectId(doc!.id) })) === 0, bRe.json);
  expect("Business B can't re-index A's document (404)", (await ownerB.call("POST", `/api/knowledge/documents/${doc!.id}/reindex`)).status === 404);
  const re = await ownerA.call("POST", "/api/knowledge/reindex");
  expect("Re-index all: indexes the old document, nothing remaining", re.status === 200 && re.json?.indexed === 1 && re.json?.failed === 0 && re.json?.remaining === 0, re.json);
  expect("Its chunks are back", (await chunks.countDocuments({ sourceId: new ObjectId(doc!.id) })) === saved.length);
  const one = await ownerA.call("POST", `/api/knowledge/documents/${doc!.id}/reindex`);
  expect("Re-index one document: same chunks, no duplicates", one.status === 200 && one.json?.document?.index?.status === "ready" && (await chunks.countDocuments({ sourceId: new ObjectId(doc!.id) })) === saved.length, one.json?.document?.index);

  // ── 8. Delete removes the chunks ───────────────────────────
  expect("Deleting the FAQ deletes its chunk", (await ownerA.call("DELETE", `/api/knowledge/faqs/${faq!.id}`)).status === 204 && (await chunks.countDocuments({ sourceId: new ObjectId(faq!.id) })) === 0);
  expect("Deleting the document deletes its chunks", (await ownerA.call("DELETE", `/api/knowledge/documents/${doc!.id}`)).status === 204 && (await chunks.countDocuments({ businessId: new ObjectId(bizA) })) === 0);
}

async function cleanup() {
  const ids = created.businessIds.filter(Boolean).map((id) => new ObjectId(id));
  const { businesses, users, sessions, documents, faqs, chunks } = await collections();
  for (const d of await documents.find({ businessId: { $in: ids }, file: { $exists: true } }, { projection: { file: 1 } }).toArray()) {
    await deleteFile(d.file!.publicId, "raw").catch(() => {});
  }
  await documents.deleteMany({ businessId: { $in: ids } });
  await faqs.deleteMany({ businessId: { $in: ids } });
  const ch = await chunks.deleteMany({ businessId: { $in: ids } });
  await sessions.deleteMany({ businessId: { $in: ids } });
  const u = await users.deleteMany({ $or: [{ businessId: { $in: ids } }, { email: { $in: created.emails } }] });
  const b = await businesses.deleteMany({ _id: { $in: ids } });
  console.log(`\nCleaned up: ${b.deletedCount} businesses, ${u.deletedCount} users, ${ch.deletedCount} leftover chunks.`);
}

try {
  await main();
} catch (err) {
  failed++;
  console.error("💥", err);
} finally {
  await cleanup().catch((e) => console.error("cleanup failed:", e.message));
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
