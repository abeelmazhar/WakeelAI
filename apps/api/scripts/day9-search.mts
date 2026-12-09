/**
 * Day 9 "done when" test: search returns the right chunk for 10 test
 * questions (English and Arabic), filtered by business.
 *
 * Run with the API running (npm run dev):   npm run test:day9
 * Needs: GEMINI_API_KEY (free) and the vector index (npm run db:vector-index).
 *
 * Setup: business A = the dental clinic guide PDF (6 pages, EN + AR) and two
 * FAQs that are NOT in the PDF; business B = a car parts shop with one FAQ.
 * Then: 10 questions must each find the right chunk in the top 3 (we also
 * report how many came FIRST); unrelated questions must score below the
 * "relevant" line; B never sees A's chunks
 * (and the other way round); validation, roles, and delete.
 * Deletes everything it created at the end.
 */
import { readFileSync } from "node:fs";
import { ObjectId } from "mongodb";
import { SEARCH_MIN_SCORE, type KnowledgeDocument, type SearchHit, type SearchResponse } from "@wakeel/shared";
import { collections } from "../src/db/collections.js";
import { CHUNKING } from "../src/services/chunk.js";
import { deleteFile } from "../src/services/cloudinary.js";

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
  async search(query: string, limit?: number): Promise<SearchResponse> {
    const r = await this.call("POST", "/api/knowledge/search", { query, ...(limit && { limit }) });
    if (r.status !== 200) throw new Error(`search "${query}" → ${r.status} ${JSON.stringify(r.json)}`);
    return r.json;
  }
}

let passed = 0;
let failed = 0;
function expect(name: string, ok: boolean, info?: unknown) {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok || info === undefined ? "" : `\n     got: ${JSON.stringify(info).slice(0, 500)}`}`);
}
const email = (who: string) => {
  const e = `${who}.${run}@wakeel.test`;
  created.emails.push(e);
  return e;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const show = (h: SearchHit) => `${h.score.toFixed(3)} ${h.source === "faq" ? "FAQ" : `p${h.page}`} ${h.text.replace(/\s+/g, " ").slice(0, 60)}`;

/** New chunks reach the vector index a moment after they are saved: wait for them. */
async function waitUntil(b: Browser, query: string, ok: (r: SearchResponse) => boolean) {
  for (let i = 0; i < 20; i++) {
    const r = await b.search(query);
    if (ok(r)) return r;
    await sleep(2000);
  }
  return b.search(query);
}

/**
 * The 10 "done when" questions. `match` = what the right chunk contains
 * (Arabic questions may land on the English page or the Arabic summary: both
 * are the right answer, so we check the facts, not the language).
 */
const QUESTIONS: { q: string; match: (h: SearchHit) => boolean; expect: string }[] = [
  { q: "How much does a dental implant cost?", match: (h) => h.page === 2 && h.text.includes("5,500"), expect: "page 2, implant 5,500 SAR" },
  { q: "Are you open on Friday morning?", match: (h) => h.page === 1 && h.text.includes("Friday: 4:00 PM"), expect: "page 1, working hours" },
  { q: "Which dentist does root canals?", match: (h) => h.page === 1 && h.text.includes("Khalid"), expect: "page 1, Dr. Khalid" },
  { q: "Can I drink coffee after teeth whitening?", match: (h) => h.page === 4 && h.text.includes("coffee"), expect: "page 4, whitening aftercare" },
  { q: "Is an X-ray safe while I'm pregnant?", match: (h) => h.page === 4 && /pregnan/i.test(h.text), expect: "page 4, pregnancy" },
  { q: "Do you have free Wi-Fi in the waiting room?", match: (h) => h.source === "faq" && h.text.includes("Wi-Fi"), expect: "the Wi-Fi FAQ" },
  { q: "كم سعر تقويم الأسنان الشفاف؟", match: (h) => /15000|15,000/.test(h.text), expect: "clear aligners from 15,000" },
  { q: "أين أوقف سيارتي عند زيارة العيادة؟", match: (h) => /المواقف|Parking/.test(h.text), expect: "parking (p1 or p5)" },
  { q: "هل تقبلون تأمين بوبا؟", match: (h) => /بوبا|Bupa/.test(h.text), expect: "insurance (p3 or p6)" },
  { q: "هل يوجد مكان يلعب فيه الأطفال أثناء انتظار أمهم؟", match: (h) => h.source === "faq" && h.text.includes("ألعاب"), expect: "the Arabic play-room FAQ" },
];

/** Nothing to do with a dental clinic: nothing should count as relevant. */
const OFF_TOPIC = ["What's the weather in Paris tomorrow?", "ما هي عاصمة اليابان؟", "Who won the football world cup?"];
/** Sounds like the clinic's topics but isn't in its knowledge: search can't tell, Day 10's agent must. */
const NEAR_MISS = "What is the price of a heart transplant?";

async function main() {
  const health = await (await fetch(`${API}/api/health`)).json();
  console.log(`Testing ${API}: embeddings ${health.embeddings?.provider} (${health.embeddings?.model}), relevant if score ≥ ${SEARCH_MIN_SCORE}\n`);
  if (health.embeddings?.provider === "none") throw new Error("Embeddings are off: set GEMINI_API_KEY in apps/api/.env and restart the API");

  // ── 1. Setup ───────────────────────────────────────────────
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

  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(guide)], { type: "application/pdf" }), "smile-care-clinic-guide.pdf");
  const up = await ownerA.call("POST", "/api/knowledge/documents", form);
  const doc = up.json?.document as KnowledgeDocument | undefined;
  expect("Setup: the clinic guide is uploaded and indexed", up.status === 201 && doc?.index.status === "ready", up.json?.document?.index ?? up.json);
  const faqWifi = await ownerA.call("POST", "/api/knowledge/faqs", { question: "Is there Wi-Fi at the clinic?", answer: "Yes, free Wi-Fi. The network is SmileCare-Guest and the password is on the reception desk." });
  const faqPlay = await ownerA.call("POST", "/api/knowledge/faqs", { question: "هل يمكنني إحضار أطفالي معي؟", answer: "نعم، توجد غرفة ألعاب للأطفال بجانب الاستقبال، ويمكن لأحد موظفينا مراقبتهم أثناء علاجك." });
  const faqB = await ownerB.call("POST", "/api/knowledge/faqs", { question: "How much are front brake pads for a Camry?", answer: "Front brake pads for a Toyota Camry cost 280 SAR, fitting included." });
  expect("Setup: FAQs are indexed (A: 2, B: 1)", [faqWifi, faqPlay, faqB].every((r) => r.status === 201 && r.json?.faq?.index?.status === "ready"), [faqWifi, faqPlay, faqB].map((r) => r.json?.faq?.index ?? r.json));
  // The vector index picks up new chunks a moment later.
  await waitUntil(ownerA, "Wi-Fi password", (r) => r.results.some((h) => h.source === "faq") && r.results.some((h) => h.source === "document"));
  await waitUntil(ownerA, "غرفة ألعاب للأطفال", (r) => r.results.some((h) => h.text.includes("ألعاب")));
  await waitUntil(ownerB, "brake pads", (r) => r.results.length > 0);

  // ── 2. The 10 questions: the right chunk is in the top 3 ───
  console.log("");
  let first = 0;
  const rightScores: number[] = [];
  for (const { q, match, expect: want } of QUESTIONS) {
    const r = await ownerA.search(q);
    const pos = r.results.slice(0, 3).findIndex(match);
    const hit = r.results[pos];
    const ok = pos >= 0 && hit.relevant;
    if (ok) rightScores.push(hit.score);
    if (pos === 0) first++;
    expect(`"${q}" → ${want}`, ok, r.results.slice(0, 3).map(show));
    if (ok) console.log(`     #${pos + 1}  ${show(hit)}  (${r.tookMs} ms)`);
  }
  console.log(`\n     ${rightScores.length}/10 in the top 3, ${first}/10 first; right answers scored ${Math.min(...rightScores).toFixed(3)}–${Math.max(...rightScores).toFixed(3)}`);

  // ── 3. Unrelated questions: nothing relevant ───────────────
  let highestOff = 0;
  for (const q of OFF_TOPIC) {
    const r = await ownerA.search(q);
    highestOff = Math.max(highestOff, r.results[0]?.score ?? 0);
    expect(`Unrelated "${q}" → nothing relevant`, r.results.every((h) => !h.relevant), r.results.slice(0, 2).map(show));
  }
  console.log(`     highest unrelated score: ${highestOff.toFixed(3)} (the line is ${SEARCH_MIN_SCORE})`);
  const near = await ownerA.search(NEAR_MISS);
  console.log(`     near miss "${NEAR_MISS}": top ${show(near.results[0])}\n     (search can't say "not here" for this one: the Day 10 agent must)\n`);

  // ── 4. Response shape ──────────────────────────────────────
  const r = await ownerA.search("implant price", 3);
  expect("Each hit has file name, page, source id, text and score", r.results.length === 3 && r.results.every((h) => h.sourceName && "page" in h && ObjectId.isValid(h.sourceId) && h.text && h.score > 0 && h.score <= 1), r.results[0]);
  expect("A document hit names the file; an FAQ hit names its question", r.results.some((h) => h.sourceName === "smile-care-clinic-guide.pdf") && (await ownerA.search("Wi-Fi")).results.some((h) => h.source === "faq" && h.sourceName === "Is there Wi-Fi at the clinic?" && h.page === null));
  expect("`limit` is respected and results are best first", r.results.every((h, i) => i === 0 || r.results[i - 1].score >= h.score), r.results.map((h) => h.score));
  expect("The default is 5 results", (await ownerA.search("dentist")).results.length === 5);
  expect("The response says which model and how long it took", r.model === health.embeddings.model && r.tookMs > 0, { model: r.model, tookMs: r.tookMs });

  // ── 5. Tenant isolation ────────────────────────────────────
  const aIds = new Set([doc!.id, faqWifi.json.faq.id, faqPlay.json.faq.id]);
  const bAsks = await ownerB.search("How much does a dental implant cost?", 10);
  expect("B asks about implants: gets only B's own chunk, none of A's", bAsks.results.length === 1 && bAsks.results.every((h) => !aIds.has(h.sourceId) && h.text.includes("brake")), bAsks.results.map(show));
  const aAsks = await ownerA.search("How much are brake pads for a Camry?", 10);
  expect("A asks about brake pads: never gets B's FAQ", aAsks.results.length === 10 && aAsks.results.every((h) => aIds.has(h.sourceId)), aAsks.results.map(show));
  const bRight = await ownerB.search("Camry brake pads price");
  expect("B finds its own FAQ, relevant", bRight.results[0]?.text.includes("280 SAR") && bRight.results[0].relevant, bRight.results.map(show));

  // ── 6. Validation and roles ────────────────────────────────
  const anon = new Browser();
  expect("Not logged in → 401", (await anon.call("POST", "/api/knowledge/search", { query: "implant" })).status === 401);
  expect("Reviewers can search (it only reads)", (await reviewer.call("POST", "/api/knowledge/search", { query: "implant price" })).json?.results?.length === 5);
  const empty = await ownerA.call("POST", "/api/knowledge/search", { query: "  " });
  expect("Empty question → 400 validation_error", empty.status === 400 && empty.json?.error?.code === "validation_error", empty.json);
  expect("Question over 500 characters → 400", (await ownerA.call("POST", "/api/knowledge/search", { query: "a".repeat(501) })).status === 400);
  expect("limit above 10 → 400", (await ownerA.call("POST", "/api/knowledge/search", { query: "implant", limit: 11 })).status === 400);
  const noOrigin = await fetch(`${API}/api/knowledge/search`, { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example", cookie: ownerA.cookie }, body: JSON.stringify({ query: "implant" }) });
  expect("Another website can't use the login cookie → 403", noOrigin.status === 403, noOrigin.status);

  // ── 7. Chunk size changed (Day 9: 1000 → 500) → re-index ──
  const { documents } = await collections();
  await documents.updateOne({ _id: new ObjectId(doc!.id) }, { $set: { "index.chunking": "1000/150" } }); // looks like a Day 8 upload
  const stale = await ownerA.call("GET", "/api/knowledge/documents");
  expect("A document cut with the old chunk size shows as not searchable yet", stale.json?.documents?.[0]?.index?.status === "pending", stale.json?.documents?.[0]?.index);
  await documents.updateOne({ _id: new ObjectId(doc!.id) }, { $set: { "index.chunking": CHUNKING } });

  // ── 8. Deleted knowledge stops being found ─────────────────
  await ownerA.call("DELETE", `/api/knowledge/faqs/${faqWifi.json.faq.id}`);
  const gone = await waitUntil(ownerA, "Wi-Fi password", (x) => !x.results.some((h) => h.sourceId === faqWifi.json.faq.id));
  expect("A deleted FAQ is no longer found", !gone.results.some((h) => h.sourceId === faqWifi.json.faq.id), gone.results.map(show));
  await ownerA.call("DELETE", `/api/knowledge/documents/${doc!.id}`);
  const goneDoc = await waitUntil(ownerA, "implant price", (x) => x.results.length === 1);
  expect("A deleted document is no longer found (only the FAQ is left)", goneDoc.results.length === 1 && goneDoc.results[0].source === "faq", goneDoc.results.map(show));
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
