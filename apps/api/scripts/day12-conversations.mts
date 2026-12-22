/**
 * Day 12 "done when" test: website chats are SAVED and the owner reads them
 * in the Inbox API, with every business kept separate.
 *
 * Run with the API running (npm run dev):   npm run test:day12
 * Needs: GEMINI_API_KEY (free) for the chat part.
 *
 * Covers: a chat with a conversation id is saved (question + answer, sources,
 * origin, language); the same id continues the same conversation; a new id
 * starts a new one; "couldn't answer" is counted; filters (unread,
 * unanswered); mark as read; cursor pages; the visitor's cv_ id never reaches
 * the dashboard; business B can't see A's chats (and the same cv_ id in B is
 * a different conversation); reviewers can read; logged-out → 401; no id →
 * nothing saved; a bad id → 400. Deletes everything it created at the end.
 */
import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { readAgentEvents, type AgentEvent, type ConversationDetail, type ConversationSummary } from "@wakeel/shared";
import { collections } from "../src/db/collections.js";

const API = (process.env.TEST_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
const DASHBOARD = "http://localhost:3000";
const SITE = "https://clinic-site.example";
const run = Date.now().toString(36);
const created = { businessIds: [] as string[], emails: [] as string[] };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const newCv = () => `cv_${randomBytes(16).toString("base64url")}`;

class Browser {
  cookie = "";
  async call(method: string, path: string, body?: unknown) {
    const res = await fetch(API + path, {
      method,
      headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), origin: DASHBOARD, ...(this.cookie ? { cookie: this.cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) this.cookie = setCookie.split(";")[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  }
}

/** A visitor on the business's website asks one question (retries when the free AI quota is busy). */
async function ask(key: string, question: string, conversationId?: unknown) {
  for (let i = 0; ; i++) {
    const res = await fetch(`${API}/api/widget/${key}/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: SITE },
      body: JSON.stringify({ messages: [{ role: "user", content: question }], ...(conversationId !== undefined && { conversationId }) }),
    });
    const out = { status: res.status, events: [] as string[], text: "", json: null as any };
    if (!res.headers.get("content-type")?.startsWith("text/event-stream")) out.json = await res.json().catch(() => null);
    else
      await readAgentEvents(res.body!, (e: AgentEvent) => {
        out.events.push(e.event);
        if (e.event === "delta") out.text += e.data.text;
      });
    const busy = out.json?.error?.code === "ai_busy" || out.events.includes("error");
    if (!busy || i === 3) return out;
    console.log("     (AI busy: free quota, waiting 30 s)");
    await sleep(30_000);
  }
}

let passed = 0;
let failed = 0;
function expect(name: string, ok: boolean, info?: unknown) {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok || info === undefined ? "" : `\n     got: ${JSON.stringify(info).slice(0, 600)}`}`);
}
const email = (who: string) => {
  const e = `${who}.${run}@wakeel.test`;
  created.emails.push(e);
  return e;
};

async function main() {
  const health = await (await fetch(`${API}/api/health`)).json();
  console.log(`Testing ${API} (version ${health.version}), chat ${health.ai?.provider}\n`);
  expect("Health reports version 0.12.0 or later", Number(String(health.version).split(".")[1]) >= 12, health.version);

  // ── 1. Setup: two businesses, a reviewer, one FAQ each, widget keys ──
  const PASS = randomBytes(12).toString("base64url");
  const ownerA = new Browser();
  const regA = await ownerA.call("POST", "/api/auth/register", { businessName: "Inbox Dental", name: "Sara A", email: email("i-owner-a"), password: PASS });
  created.businessIds.push(regA.json?.business?.id);
  const ownerB = new Browser();
  const regB = await ownerB.call("POST", "/api/auth/register", { businessName: "Inbox Auto Parts", name: "Omar B", email: email("i-owner-b"), password: PASS });
  created.businessIds.push(regB.json?.business?.id);
  const revEmail = email("i-rev-a");
  await ownerA.call("POST", "/api/team", { name: "Ali Reviewer", email: revEmail, role: "reviewer", password: PASS });
  const reviewer = new Browser();
  await reviewer.call("POST", "/api/auth/login", { email: revEmail, password: PASS });
  const faqA = await ownerA.call("POST", "/api/knowledge/faqs", { question: "How much is a dental implant?", answer: "A dental implant with crown costs 5,500 SAR per tooth." });
  await ownerB.call("POST", "/api/knowledge/faqs", { question: "How much are brake pads for a Camry?", answer: "Front brake pads for a Toyota Camry cost 280 SAR." });
  const keyA = (await ownerA.call("GET", "/api/business/widget")).json?.widget?.key as string;
  const keyB = (await ownerB.call("GET", "/api/business/widget")).json?.widget?.key as string;
  expect("Setup: 2 businesses, a reviewer, FAQs and widget keys", regA.status === 201 && regB.status === 201 && faqA.status === 201 && !!keyA && !!keyB);
  // New chunks reach Atlas's vector index a moment later: wait until both FAQs can be found.
  for (let i = 0; i < 20; i++) {
    const sa = await ownerA.call("POST", "/api/knowledge/search", { query: "dental implant" });
    const sb = await ownerB.call("POST", "/api/knowledge/search", { query: "brake pads" });
    if (sa.json?.results?.length && sb.json?.results?.length) break;
    await sleep(1500);
  }

  const list = async (who: Browser, query = "") => (await who.call("GET", `/api/conversations${query}`)) as { status: number; json: { conversations: ConversationSummary[]; nextCursor: string | null; unreadCount: number } };
  const empty = await list(ownerA);
  expect("Inbox starts empty", empty.status === 200 && empty.json.conversations.length === 0 && empty.json.unreadCount === 0 && empty.json.nextCursor === null, empty.json);

  // ── 2. A visitor chats: saved ──────────────────────────────
  const cv1 = newCv();
  const q1 = await ask(keyA, "How much is a dental implant?", cv1);
  expect("Visitor 1 gets a streamed answer", q1.status === 200 && q1.events.includes("done") && /5[,.]?500/.test(q1.text), q1);
  let l = await list(ownerA);
  let c1 = l.json.conversations[0];
  expect("…and the chat is in the Inbox: 2 messages, unread, from the website", l.json.conversations.length === 1 && c1.messageCount === 2 && c1.unread && c1.origin === SITE && c1.channel === "widget", l.json);
  expect("Last message is the agent's answer; language English; a short visitor code", c1.lastMessage.role === "assistant" && /5[,.]?500/.test(c1.lastMessage.text) && c1.language === "en" && /^[0-9A-F]{4}$/.test(c1.visitor), c1);
  expect("The visitor's cv_ id never reaches the dashboard", !JSON.stringify(l.json).includes(cv1));

  // Same id = same conversation; a question it can't answer is counted.
  const q2 = await ask(keyA, "Write a Python function that sorts a list of numbers", cv1);
  expect("Visitor 1 asks something unrelated (answered with \"I don't know\")", q2.status === 200 && q2.events.includes("done"), q2);
  l = await list(ownerA);
  c1 = l.json.conversations[0];
  expect("Same id → same conversation (4 messages), 1 not answered", l.json.conversations.length === 1 && c1.messageCount === 4 && c1.unanswered === 1, c1);

  // A second visitor (new id), in Arabic.
  const cv2 = newCv();
  const q3 = await ask(keyA, "كم سعر زراعة الأسنان؟", cv2);
  expect("Visitor 2 asks in Arabic", q3.status === 200 && q3.events.includes("done"), q3);
  l = await list(ownerA);
  const [newest, older] = l.json.conversations;
  expect("New id → a second conversation, newest first, language Arabic", l.json.conversations.length === 2 && newest.language === "ar" && older.id === c1.id && l.json.unreadCount === 2, l.json);

  // ── 3. One conversation ────────────────────────────────────
  const d = await ownerA.call("GET", `/api/conversations/${c1.id}`);
  const conv = d.json?.conversation as ConversationDetail;
  expect("Open it: 4 messages in order (visitor, agent, visitor, agent)", d.status === 200 && conv.messages.map((m) => m.role).join() === "user,assistant,user,assistant", conv?.messages);
  expect("The answer is marked answered, with the FAQ it cited", conv.messages[1].answered === true && conv.messages[1].sources?.some((s) => s.source === "faq") === true, conv.messages[1]);
  expect("The unrelated question is marked NOT answered", conv.messages[3].answered === false, conv.messages[3]);
  expect("Opening does not mark it read by itself (GET never changes data)", (await list(ownerA)).json.unreadCount === 2);

  // ── 4. Filters + read ──────────────────────────────────────
  const una = await list(ownerA, "?filter=unanswered");
  expect("Filter \"not answered\" → only visitor 1", una.json.conversations.length === 1 && una.json.conversations[0].id === c1.id, una.json);
  const read = await ownerA.call("POST", `/api/conversations/${c1.id}/read`);
  expect("Mark as read → 204", read.status === 204, read);
  const unread = await list(ownerA, "?filter=unread");
  expect("Filter \"unread\" → only visitor 2 now (count 1)", unread.json.conversations.length === 1 && unread.json.conversations[0].id === newest.id && unread.json.unreadCount === 1, unread.json);
  await ask(keyA, "Thank you!", cv1);
  const again = await ownerA.call("GET", `/api/conversations/${c1.id}`);
  expect("A new message makes it unread again", again.json?.conversation?.unread === true && again.json?.conversation?.messageCount === 6, again.json?.conversation);
  expect("Bad filter → 400", (await list(ownerA, "?filter=spam")).status === 400);

  // ── 5. Pages ───────────────────────────────────────────────
  const p1 = await list(ownerA, "?limit=1");
  const p2 = await list(ownerA, `?limit=1&cursor=${encodeURIComponent(p1.json.nextCursor ?? "")}`);
  expect("Page 1 (limit 1) has a next cursor", p1.json.conversations.length === 1 && !!p1.json.nextCursor, p1.json);
  expect("Page 2 has the other conversation and no more pages", p2.json.conversations.length === 1 && p2.json.conversations[0].id !== p1.json.conversations[0].id && p2.json.nextCursor === null, p2.json);
  expect("Bad cursor → 400", (await list(ownerA, "?cursor=nonsense")).status === 400);

  // ── 6. Isolation ───────────────────────────────────────────
  expect("Business B's Inbox is empty (can't see A's chats)", (await list(ownerB)).json.conversations.length === 0);
  expect("B opening A's conversation → 404", (await ownerB.call("GET", `/api/conversations/${c1.id}`)).status === 404);
  expect("B marking A's conversation read → 404", (await ownerB.call("POST", `/api/conversations/${c1.id}/read`)).status === 404);
  await ask(keyB, "How much are brake pads for a Camry?", cv1); // same cv_ id, OTHER business
  const lb = await list(ownerB);
  const a1 = await ownerA.call("GET", `/api/conversations/${c1.id}`);
  expect("The same cv_ id on B's widget is B's own conversation", lb.json.conversations.length === 1 && lb.json.conversations[0].id !== c1.id && lb.json.conversations[0].messageCount === 2, lb.json);
  expect("…and A's conversation didn't change (still 6 messages)", a1.json?.conversation?.messageCount === 6, a1.json?.conversation?.messageCount);

  // ── 7. Who can read ────────────────────────────────────────
  expect("A reviewer can read the Inbox", (await list(reviewer)).status === 200 && (await reviewer.call("GET", `/api/conversations/${c1.id}`)).status === 200);
  expect("Logged out → 401", (await new Browser().call("GET", "/api/conversations")).status === 401);
  expect("Unknown id → 404", (await ownerA.call("GET", `/api/conversations/${new ObjectId().toHexString()}`)).status === 404);

  // ── 8. What is NOT saved ───────────────────────────────────
  const before = (await list(ownerA)).json.conversations.length;
  const noId = await ask(keyA, "How much is a dental implant?");
  expect("No conversation id → the chat still works…", noId.status === 200 && noId.events.includes("done"), noId);
  expect("…but nothing is saved", (await list(ownerA)).json.conversations.length === before);
  const badId = await ask(keyA, "Hello", "abc");
  expect("A malformed conversation id → 400 validation_error", badId.status === 400 && badId.json?.error?.code === "validation_error", badId.json);
}

async function cleanup() {
  const ids = created.businessIds.filter(Boolean).map((id) => new ObjectId(id));
  const { businesses, users, sessions, faqs, chunks, conversations } = await collections();
  const cv = await conversations.deleteMany({ businessId: { $in: ids } });
  await faqs.deleteMany({ businessId: { $in: ids } });
  await chunks.deleteMany({ businessId: { $in: ids } });
  await sessions.deleteMany({ businessId: { $in: ids } });
  const u = await users.deleteMany({ $or: [{ businessId: { $in: ids } }, { email: { $in: created.emails } }] });
  await (await collections()).actionLogs.deleteMany({ businessId: { $in: ids } }); // Day 16: the agent's tool calls are logged
  await Promise.all([(await collections()).invoices.deleteMany({ businessId: { $in: ids } }), (await collections()).leads.deleteMany({ businessId: { $in: ids } })]); // Day 17
  const b = await businesses.deleteMany({ _id: { $in: ids } });
  console.log(`\nCleaned up: ${b.deletedCount} businesses, ${u.deletedCount} users, ${cv.deletedCount} conversations.`);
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
