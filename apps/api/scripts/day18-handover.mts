/**
 * Day 18 "done when" test: an angry or unclear message moves the chat to
 * "Needs human"; staff take over and reply from the Inbox.
 *
 * Run with the API running (npm run dev):   npm run test:day18
 * Needs: GEMINI_API_KEY (free) for the embeddings and for part 4.
 *
 * Part 1 (no AI): handing over, the paused AI, the Inbox filter and count.
 * Part 2 (no AI): take over, reply, "someone else has it", give back; roles and
 *   isolation; the widget's updates endpoint.
 * Part 3 (no model): the "stuck" rule: two "I don't know" answers in a row.
 * Part 4 (real AI): an angry customer, a customer asking for a person (Arabic),
 *   a normal question that stays with the AI, the test chat.
 * Deletes everything it created at the end.
 */
import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { readAgentEvents, type AgentDone, type AgentEvent, type ConversationResponse, type ConversationsResponse, type WidgetConversationUpdate } from "@wakeel/shared";
import { collections } from "../src/db/collections.js";
import { saveQuestion, saveReply } from "../src/services/conversations.js";
import { requestHuman } from "../src/services/handover.js";

const API = (process.env.TEST_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
const DASHBOARD = "http://localhost:3000";
const SITE = "https://clinic-site.example";
const run = Date.now().toString(36);
const created = { businessIds: [] as string[], emails: [] as string[] };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cv = () => `cv_${randomBytes(16).toString("base64url")}`;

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
    return { status: res.status, json: res.status === 204 ? null : await res.json().catch(() => null) };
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
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

type History = { role: "user" | "assistant"; content: string }[];
/** One website chat message (or the dashboard's test chat with `owner`). */
async function ask(where: { key: string; conversationId: string } | { owner: Browser }, text: string, history: History = [], quiet = false) {
  const [path, headers, conversationId] =
    "key" in where ? [`/api/widget/${where.key}/chat`, { origin: SITE }, where.conversationId] : ["/api/agent/chat", { origin: DASHBOARD, cookie: where.owner.cookie }, undefined];
  for (let i = 0; ; i++) {
    const res = await fetch(API + path, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers } as Record<string, string>,
      body: JSON.stringify({ messages: [...history, { role: "user", content: text }], conversationId }),
    });
    const out = { text: "", done: null as AgentDone | null, busy: false };
    if (!res.headers.get("content-type")?.startsWith("text/event-stream")) out.busy = true;
    else
      await readAgentEvents(res.body!, (e: AgentEvent) => {
        if (e.event === "delta") out.text += e.data.text;
        else if (e.event === "done") out.done = e.data;
        else if (e.event === "error") out.busy = true;
      });
    if (!out.busy || i === 3) {
      if (!quiet) console.log(`     👤 ${text}\n     🤖 ${oneLine(out.text).slice(0, 260) || "(no reply)"}  [tools: ${out.done?.tools.join(", ") || "none"}${out.done?.handedOver ? ", handed over" : ""}]`);
      return out;
    }
    console.log("     (AI busy: free quota, waiting 30 s)");
    await sleep(30_000);
  }
}

async function updates(key: string, conversationId: string, after = new Date(0).toISOString(), origin = SITE) {
  const res = await fetch(`${API}/api/widget/${key}/conversations/${conversationId}?after=${encodeURIComponent(after)}`, { headers: { origin } });
  return { status: res.status, json: (await res.json().catch(() => null)) as WidgetConversationUpdate | null, cache: res.headers.get("cache-control") };
}

async function main() {
  const health = await (await fetch(`${API}/api/health`)).json();
  console.log(`Testing ${API} (version ${health.version}), chat ${health.ai?.provider}\n`);
  expect("Health reports version 0.18.0 or later", Number(String(health.version).split(".")[1]) >= 18, health.version);

  // ── Setup ───────────────────────────────────────────────────
  const PASS = randomBytes(12).toString("base64url");
  const ownerA = new Browser();
  const regA = await ownerA.call("POST", "/api/auth/register", { businessName: "Noor Dental Test", name: "Sara Owner", email: email("h-owner-a"), password: PASS });
  created.businessIds.push(regA.json?.business?.id);
  const ownerB = new Browser();
  const regB = await ownerB.call("POST", "/api/auth/register", { businessName: "Cafe Test", name: "Omar B", email: email("h-owner-b"), password: PASS });
  created.businessIds.push(regB.json?.business?.id);
  const login = async (role: "manager" | "reviewer", name: string) => {
    const e = email(`h-${role}`);
    await ownerA.call("POST", "/api/team", { name, email: e, role, password: PASS });
    const b = new Browser();
    await b.call("POST", "/api/auth/login", { email: e, password: PASS });
    return b;
  };
  const manager = await login("manager", "Huda Manager");
  const reviewer = await login("reviewer", "Ali Reviewer");
  const keyA = (await ownerA.call("GET", "/api/business/widget")).json?.widget?.key as string;
  const keyB = (await ownerB.call("GET", "/api/business/widget")).json?.widget?.key as string;
  const settingsA = (await ownerA.call("GET", "/api/business")).json.business;
  await ownerA.call("PUT", "/api/business", { ...settingsA, phone: "0112345678" });
  expect("Setup: 2 businesses, a manager and a reviewer, widget keys", regA.status === 201 && regB.status === 201 && !!manager.cookie && !!reviewer.cookie && !!keyA && !!keyB);
  const idA = new ObjectId(regA.json.business.id as string);
  const { conversations } = await collections();

  // ── 1. Handing over, the paused AI ─────────────────────────
  console.log("\n── Handing over (no AI) ──");
  const pub = cv();
  const ref = { businessId: idA, publicId: pub };
  await saveQuestion(ref, "My filling fell out again!", SITE);
  await saveReply(ref, { text: "I'm sorry to hear that.", answered: true, sources: [] });
  const first = await requestHuman(ref, "angry", "Filling fell out again, wants it fixed");
  const again = await requestHuman(ref, "asked_for_human", null);
  const doc = await conversations.findOne(ref);
  expect("requestHuman → status needs_human, with the reason and summary; asking again changes nothing", first && !again && doc?.status === "needs_human" && doc.handover?.reason === "angry" && doc.handover.summary === "Filling fell out again, wants it fixed" && doc.unread, doc);
  const convId = doc!._id.toHexString();

  const paused = await ask({ key: keyA, conversationId: pub }, "Hello?? Is anyone there?", [], true);
  const afterPause = await conversations.findOne(ref);
  expect(
    "While it waits for a person, the AI is paused: no AI answer, a notice with the business phone, done.handedOver",
    paused.done?.handedOver === true && paused.done.tools.length === 0 && /team/i.test(paused.text) && paused.text.includes("0112345678") && afterPause?.messages.at(-1)?.role === "user" && afterPause.messageCount === 3,
    { text: paused.text, done: paused.done, last: afterPause?.messages.at(-1) },
  );
  const pausedAr = await ask({ key: keyA, conversationId: pub }, "وينكم؟ أبي أحد يرد علي", [], true);
  expect("…in the customer's language (Arabic)", /فريقنا/.test(pausedAr.text), pausedAr.text);

  const list = (await ownerA.call("GET", "/api/conversations?filter=needs_human")).json as ConversationsResponse;
  expect(
    "Inbox: the 'Needs human' filter shows it, with the count, the reason and no visitor id",
    list.conversations.length === 1 && list.needsHumanCount === 1 && list.conversations[0].status === "needs_human" && list.conversations[0].handover?.reason === "angry" && !JSON.stringify(list).includes(pub),
    list,
  );
  const all = (await ownerA.call("GET", "/api/conversations")).json as ConversationsResponse;
  expect("Business B sees nothing of it", ((await ownerB.call("GET", "/api/conversations?filter=needs_human")).json as ConversationsResponse).needsHumanCount === 0 && all.needsHumanCount === 1);

  // ── 2. Staff ────────────────────────────────────────────────
  console.log("\n── Take over, reply, give back (no AI) ──");
  const revTake = await reviewer.call("POST", `/api/conversations/${convId}/takeover`);
  const revReply = await reviewer.call("POST", `/api/conversations/${convId}/reply`, { text: "Hi" });
  const otherTake = await ownerB.call("POST", `/api/conversations/${convId}/takeover`);
  const anonTake = await new Browser().call("POST", `/api/conversations/${convId}/takeover`);
  expect("Reviewer 403 (take over and reply), another business 404, no login 401", revTake.status === 403 && revReply.status === 403 && otherTake.status === 404 && anonTake.status === 401, [revTake.status, revReply.status, otherTake.status, anonTake.status]);

  const take = await manager.call("POST", `/api/conversations/${convId}/takeover`);
  const takeTwice = await manager.call("POST", `/api/conversations/${convId}/takeover`);
  const c1 = (take.json as ConversationResponse)?.conversation;
  expect("The manager takes over → status human, assigned to Huda (pressing twice is fine)", take.status === 200 && takeTwice.status === 200 && c1?.status === "human" && c1.assignee?.name === "Huda Manager", take.json);
  const ownerTake = await ownerA.call("POST", `/api/conversations/${convId}/takeover`);
  const ownerReply = await ownerA.call("POST", `/api/conversations/${convId}/reply`, { text: "I'll help you" });
  expect("Someone else has it → the owner gets 409 taken_by_someone_else (take over and reply)", ownerTake.status === 409 && ownerReply.status === 409 && ownerTake.json?.error?.code === "taken_by_someone_else", [ownerTake.json, ownerReply.status]);
  const empty = await manager.call("POST", `/api/conversations/${convId}/reply`, { text: "   " });
  expect("An empty reply → 400", empty.status === 400, empty.json);

  const t0 = new Date().toISOString();
  const reply = await manager.call("POST", `/api/conversations/${convId}/reply`, { text: "Hi, I'm Huda from the clinic. I'm sorry! Can you come in tomorrow at 10?" });
  const c2 = (reply.json as ConversationResponse)?.conversation;
  const staffMsg = c2?.messages.at(-1);
  expect("The manager replies → a staff message with her name; the list shows it as the last message", reply.status === 200 && staffMsg?.role === "staff" && staffMsg.author === "Huda Manager" && c2.lastMessage.role === "staff", c2?.messages.at(-1));
  expect("The staff member's user id is not in the answer", !JSON.stringify(reply.json).includes("authorId"));

  const u1 = await updates(keyA, pub);
  const u2 = await updates(keyA, pub, staffMsg!.at);
  expect("Widget updates: status human, the reply with her name; nothing newer after it; not cached", u1.status === 200 && u1.json?.status === "human" && u1.json.messages.length === 1 && u1.json.messages[0].author === "Huda Manager" && u1.json.messages[0].at > t0 && u2.json?.messages.length === 0 && u1.cache === "no-store", [u1, u2]);
  const unknown = await updates(keyA, cv());
  const wrongKey = await updates(keyB, pub);
  const bad = await updates(keyA, "cv_bad");
  expect("Unknown chat or another business's key → status ai, no messages (nothing to learn); a malformed id → 404", unknown.json?.status === "ai" && unknown.json.messages.length === 0 && wrongKey.json?.status === "ai" && wrongKey.json.messages.length === 0 && bad.status === 404, [unknown.json, wrongKey.json, bad.status]);

  const during = await ask({ key: keyA, conversationId: pub }, "Yes, 10 is fine, thank you", [], true);
  const withPerson = await conversations.findOne(ref);
  expect("While a person has it: the customer's message is saved, no notice, no AI", during.done?.handedOver === true && during.text === "" && withPerson?.messages.at(-1)?.text === "Yes, 10 is fine, thank you" && withPerson.unread, { during, last: withPerson?.messages.at(-1) });

  const back = await ownerA.call("POST", `/api/conversations/${convId}/release`);
  const revBack = await reviewer.call("POST", `/api/conversations/${convId}/release`);
  const u3 = await updates(keyA, pub, staffMsg!.at);
  expect("Give back to AI (owner): status ai, nobody assigned; the widget sees status ai; reviewer 403", back.status === 200 && back.json?.conversation?.status === "ai" && back.json.conversation.assignee === null && u3.json?.status === "ai" && revBack.status === 403, [back.json?.conversation?.status, u3.json, revBack.status]);
  const replyTakes = await ownerA.call("POST", `/api/conversations/${convId}/reply`, { text: "Sara here: see you tomorrow!" });
  expect("Replying to a chat the AI has takes it over (the owner now)", replyTakes.status === 200 && replyTakes.json?.conversation?.status === "human" && replyTakes.json.conversation.assignee?.name === "Sara Owner", replyTakes.json?.conversation);
  await ownerA.call("POST", `/api/conversations/${convId}/release`);

  // ── 3. The "stuck" rule (no model) ───────────────────────────
  console.log("\n── Two 'I don't know' in a row (no model call) ──");
  // Business B: no documents and ALL tools off except handover → the server answers "I don't know" itself.
  const agentB = (await ownerB.call("GET", "/api/agent/settings")).json.agent;
  const toolsOff = Object.fromEntries(Object.keys(agentB.tools).map((t) => [t, t === "handOverToHuman"]));
  // The handover tool on means the model IS called; switch everything off first to test the rule without a model.
  await ownerB.call("PUT", "/api/agent/settings", { ...agentB, tools: { ...toolsOff, handOverToHuman: false } });
  const pubB = cv();
  const m1 = await ask({ key: keyB, conversationId: pubB }, "Do you repair cars?", [], true);
  const m2 = await ask({ key: keyB, conversationId: pubB }, "What about motorbikes?", [], true);
  const notMoved = await conversations.findOne({ businessId: new ObjectId(regB.json.business.id as string), publicId: pubB });
  expect("With the handover switched off, two misses stay with the AI", m1.done?.answered === false && m2.done?.answered === false && !m2.done?.handedOver && (notMoved?.status ?? "ai") === "ai", { m2: m2.done, status: notMoved?.status });

  // Switched on: the model is offered the tool, so the message goes to the model; the rule still applies on the 2nd miss.
  await ownerB.call("PUT", "/api/agent/settings", { ...agentB, tools: toolsOff });
  const pubB2 = cv();
  const s1 = await ask({ key: keyB, conversationId: pubB2 }, "Do you repair cars?");
  const s2 = await ask({ key: keyB, conversationId: pubB2 }, "Do you sell bicycles?", [{ role: "user", content: "Do you repair cars?" }, { role: "assistant", content: s1.text }]);
  const stuck = await conversations.findOne({ businessId: new ObjectId(regB.json.business.id as string), publicId: pubB2 });
  expect(
    "The 2nd 'I don't know' in a row → Needs human (reason stuck, or the agent handed over itself), and the customer is told",
    s1.done?.answered === false && s2.done?.handedOver === true && stuck?.status === "needs_human" && /team/i.test(s2.text),
    { s1: s1.done, s2: s2.done, text: s2.text, status: stuck?.status, handover: stuck?.handover },
  );

  // ── 4. The real agent ───────────────────────────────────────
  console.log("\n── From the chat (real AI) ──");
  const angry = cv();
  const a1 = await ask({ key: keyA, conversationId: angry }, "This is the third time you messed up my appointment. I'm really angry, this is unacceptable!");
  const aDoc = await conversations.findOne({ businessId: idA, publicId: angry });
  expect("An angry customer → handOverToHuman, Needs human (angry), told a person will reply", !!a1.done?.tools.includes("handOverToHuman") && a1.done.handedOver === true && aDoc?.status === "needs_human" && aDoc.handover?.reason === "angry" && !!aDoc.handover.summary, { done: a1.done, handover: aDoc?.handover });
  const a2 = await ask({ key: keyA, conversationId: angry }, "Well?", [{ role: "user", content: "This is the third time you messed up my appointment. I'm really angry, this is unacceptable!" }, { role: "assistant", content: a1.text }]);
  expect("Its next message gets no AI answer, only the notice", a2.done?.tools.length === 0 && a2.done.handedOver === true && a2.text.includes("0112345678"), a2);

  const person = cv();
  await ask({ key: keyA, conversationId: person }, "أبغى أكلم موظف حقيقي لو سمحت، مو روبوت");
  const pDoc = await conversations.findOne({ businessId: idA, publicId: person });
  expect("Arabic: 'I want a real employee' → Needs human (asked_for_human)", pDoc?.status === "needs_human" && pDoc.handover?.reason === "asked_for_human", pDoc?.handover);

  const calm = cv();
  const n1 = await ask({ key: keyA, conversationId: calm }, "Hi! Are you open on Sunday?");
  const nDoc = await conversations.findOne({ businessId: idA, publicId: calm });
  expect("A normal question stays with the AI", !n1.done?.handedOver && (nDoc?.status ?? "ai") === "ai" && !!n1.done?.answered, { done: n1.done, status: nDoc?.status });

  const before = await conversations.countDocuments({ businessId: idA });
  const test = await ask({ owner: ownerA }, "I want to speak to a manager right now!");
  expect("The dashboard's test chat: the tool runs, nothing is saved", !!test.done?.tools.includes("handOverToHuman") && (await conversations.countDocuments({ businessId: idA })) === before, test.done);

  const inbox = (await ownerA.call("GET", "/api/conversations?filter=needs_human")).json as ConversationsResponse;
  expect("The Inbox now counts 2 chats needing a human (the angry one and the Arabic one)", inbox.needsHumanCount === 2, inbox.needsHumanCount);
}

async function cleanup() {
  const ids = created.businessIds.filter(Boolean).map((id) => new ObjectId(id));
  const c = await collections();
  const q = { businessId: { $in: ids } };
  const conv = await c.conversations.deleteMany(q);
  await Promise.all([c.chunks.deleteMany(q), c.agents.deleteMany(q), c.sessions.deleteMany(q), c.services.deleteMany(q), c.slots.deleteMany(q), c.bookings.deleteMany(q), c.actionLogs.deleteMany(q), c.invoices.deleteMany(q), c.leads.deleteMany(q)]);
  const u = await c.users.deleteMany({ $or: [q, { email: { $in: created.emails } }] });
  const b = await c.businesses.deleteMany({ _id: { $in: ids } });
  console.log(`\nCleaned up: ${b.deletedCount} businesses, ${u.deletedCount} users, ${conv.deletedCount} conversations.`);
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
