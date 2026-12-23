/**
 * Day 19 "done when" test: a cancel request appears in Approvals and runs only
 * after Approve.
 *
 * Run with the API running (npm run dev):   npm run test:day19
 * Needs: GEMINI_API_KEY (free) for part 4.
 *
 * Part 1 (no AI): the cancel tool files a request instead of cancelling; an
 *   invented mobile, a wrong code, asking twice.
 * Part 2 (no AI): the Approvals API: list, count, roles (reviewers decide too),
 *   isolation, Reject, Approve, "already decided", two people at the same moment.
 * Part 3 (no AI): the customer's chat gets the decision (English and Arabic);
 *   the widget sees "waiting" until then; Approve after the booking is gone → failed.
 * Part 4 (real AI): a customer asks to cancel in the website chat.
 * Deletes everything it created at the end.
 */
import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { addDays, localDateParts, readAgentEvents, type AgentDone, type AgentEvent, type ApprovalsResponse, type WidgetConversationUpdate } from "@wakeel/shared";
import { collections, type BookingDoc } from "../src/db/collections.js";
import { saveQuestion } from "../src/services/conversations.js";
import { cancelBooking } from "../src/tools/bookings.js";
import type { ToolContext } from "../src/tools/types.js";

const API = (process.env.TEST_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
const DASHBOARD = "http://localhost:3000";
const SITE = "https://clinic-site.example";
const run = Date.now().toString(36);
const created = { businessIds: [] as string[], emails: [] as string[] };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cv = () => `cv_${randomBytes(16).toString("base64url")}`;
const CODE_CHARS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const code = () => `BK-${Array.from(randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join("")}`;

class Browser {
  cookie = "";
  async call(method: string, path: string, body?: unknown, origin = DASHBOARD) {
    const res = await fetch(API + path, {
      method,
      headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), origin, ...(this.cookie ? { cookie: this.cookie } : {}) },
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

async function ask(key: string, conversationId: string, text: string) {
  for (let i = 0; ; i++) {
    const res = await fetch(`${API}/api/widget/${key}/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: SITE },
      body: JSON.stringify({ messages: [{ role: "user", content: text }], conversationId }),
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
      console.log(`     👤 ${text}\n     🤖 ${oneLine(out.text).slice(0, 300) || "(no reply)"}  [tools: ${out.done?.tools.join(", ") || "none"}${out.done?.approvalRequested ? ", approval requested" : ""}]`);
      return out;
    }
    console.log("     (AI busy: free quota, waiting 30 s)");
    await sleep(30_000);
  }
}

async function updates(key: string, conversationId: string) {
  const res = await fetch(`${API}/api/widget/${key}/conversations/${conversationId}?after=${encodeURIComponent(new Date(0).toISOString())}`, { headers: { origin: SITE } });
  return (await res.json()) as WidgetConversationUpdate;
}

async function main() {
  const health = await (await fetch(`${API}/api/health`)).json();
  console.log(`Testing ${API} (version ${health.version}), chat ${health.ai?.provider}\n`);
  expect("Health reports version 0.19.0", health.version === "0.19.0", health.version);

  // ── Setup ───────────────────────────────────────────────────
  const PASS = randomBytes(12).toString("base64url");
  const ownerA = new Browser();
  const regA = await ownerA.call("POST", "/api/auth/register", { businessName: "Noor Dental Test", name: "Sara Owner", email: email("a-owner-a"), password: PASS });
  created.businessIds.push(regA.json?.business?.id);
  const ownerB = new Browser();
  const regB = await ownerB.call("POST", "/api/auth/register", { businessName: "Cafe Test", name: "Omar B", email: email("a-owner-b"), password: PASS });
  created.businessIds.push(regB.json?.business?.id);
  const login = async (role: "manager" | "reviewer", name: string) => {
    const e = email(`a-${role}`);
    await ownerA.call("POST", "/api/team", { name, email: e, role, password: PASS });
    const b = new Browser();
    await b.call("POST", "/api/auth/login", { email: e, password: PASS });
    return b;
  };
  const manager = await login("manager", "Huda Manager");
  const reviewer = await login("reviewer", "Ali Reviewer");
  const keyA = (await ownerA.call("GET", "/api/business/widget")).json?.widget?.key as string;
  expect("Setup: 2 businesses, a manager and a reviewer", regA.status === 201 && regB.status === 201 && !!manager.cookie && !!reviewer.cookie && !!keyA);
  const idA = new ObjectId(regA.json.business.id as string);
  const { bookings, approvals, conversations } = await collections();

  // Bookings straight in the database (Day 15 tests how they are made).
  const tomorrow = addDays(localDateParts(new Date()).date, 2);
  const start = new Date(`${tomorrow}T17:00:00+03:00`);
  const svc = await ownerA.call("POST", "/api/bookings/services", { name: "Teeth cleaning", description: "", durationMinutes: 30, priceHalalas: 15000, active: true });
  const serviceId = new ObjectId(svc.json?.service?.id as string);
  const addBooking = async (customerPhone: string, conversationPublicId?: string) => {
    const doc: BookingDoc = {
      _id: new ObjectId(), businessId: idA, code: code(), serviceId, serviceName: "Teeth cleaning", durationMinutes: 30, priceHalalas: 15000,
      start, end: new Date(start.getTime() + 30 * 60_000), date: tomorrow, time: "17:00", customerName: "Sara Ahmed", customerPhone, notes: "",
      status: "booked", channel: "widget", ...(conversationPublicId && { conversationPublicId }), createdAt: new Date(),
    };
    await bookings.insertOne(doc);
    return doc;
  };

  // ── 1. The tool files a request ─────────────────────────────
  console.log("\n── The cancel tool asks, it doesn't cancel (no AI) ──");
  const chat1 = cv();
  await saveQuestion({ businessId: idA, publicId: chat1 }, "Please cancel my booking", SITE);
  const b1 = await addBooking("+966551234567", chat1);
  const ctx = (customerText: string | null): ToolContext => ({ businessId: idA, now: new Date(), channel: "widget", conversationPublicId: chat1, customerText });
  const invented = (await cancelBooking.run(ctx(`Cancel ${b1.code} please`), cancelBooking.input.parse({ code: b1.code, customerPhone: "0551234567" }))) as any;
  expect("A mobile the customer never typed → refused (missing_details), no request", invented.cancelled === false && invented.reason === "missing_details" && (await approvals.countDocuments({ businessId: idA })) === 0, invented);
  const wrongCode = (await cancelBooking.run(ctx("Cancel BK-2222AA, mobile 0551234567"), cancelBooking.input.parse({ code: "BK-2222AA", customerPhone: "0551234567" }))) as any;
  expect("A wrong code → 'no booking matches', no request", wrongCode.cancelled === false && !wrongCode.approvalRequested && (await approvals.countDocuments({ businessId: idA })) === 0, wrongCode);
  const said = `Cancel ${b1.code}, my mobile is 055 123 4567`;
  const r1 = (await cancelBooking.run(ctx(said), cancelBooking.input.parse({ code: b1.code, customerPhone: "055 123 4567" }))) as any;
  const stillBooked = await bookings.findOne({ _id: b1._id });
  const req1 = await approvals.findOne({ businessId: idA, bookingId: b1._id });
  expect(
    "Right code + typed mobile → approvalRequested, the booking is STILL booked, one pending request with a masked mobile",
    r1.approvalRequested === true && r1.cancelled === false && stillBooked?.status === "booked" && req1?.status === "pending" && req1.phoneMasked !== "+966551234567" && !JSON.stringify(req1).includes("551234567"),
    { r1, status: stillBooked?.status, req1 },
  );
  const r2 = (await cancelBooking.run(ctx(said), cancelBooking.input.parse({ code: b1.code, customerPhone: "0551234567" }))) as any;
  const asked3 = await Promise.all([1, 2, 3].map(() => cancelBooking.run(ctx(said), cancelBooking.input.parse({ code: b1.code, customerPhone: "0551234567" }))));
  expect("Asking again (and 3 times at once) → the same request, still only 1", r2.alreadyWaiting === true && asked3.every((x: any) => x.approvalRequested) && (await approvals.countDocuments({ businessId: idA })) === 1, { r2, count: await approvals.countDocuments({ businessId: idA }) });

  const waitingUpd = await updates(keyA, chat1);
  expect("The widget sees waiting: true (keeps asking for the answer)", waitingUpd.waiting === true && waitingUpd.messages.length === 0, waitingUpd);

  // ── 2. The Approvals API ────────────────────────────────────
  console.log("\n── Approvals page (no AI) ──");
  const list = (await reviewer.call("GET", "/api/approvals")).json as ApprovalsResponse;
  const one = list.approvals[0];
  expect(
    "Reviewer sees it under Waiting: the booking, the customer, a masked mobile, count 1",
    list.pendingCount === 1 && list.approvals.length === 1 && one.booking?.code === b1.code && one.customer.name === "Sara Ahmed" && /•/.test(one.customer.phoneMasked ?? "") && one.status === "pending" && one.channel === "widget",
    list,
  );
  const bList = (await ownerB.call("GET", "/api/approvals")).json as ApprovalsResponse;
  const bDecide = await ownerB.call("POST", `/api/approvals/${one.id}`, { decision: "approve" });
  const anon = await new Browser().call("GET", "/api/approvals");
  const bad = await ownerA.call("POST", `/api/approvals/${one.id}`, { decision: "maybe" });
  const badId = await ownerA.call("POST", "/api/approvals/not-an-id", { decision: "approve" });
  expect("Another business sees none (0) and can't decide it (404); no login 401; a bad decision 400; a bad id 404", bList.approvals.length === 0 && bList.pendingCount === 0 && bDecide.status === 404 && anon.status === 401 && bad.status === 400 && badId.status === 404, [bList.pendingCount, bDecide.status, anon.status, bad.status, badId.status]);

  const rejected = await reviewer.call("POST", `/api/approvals/${one.id}`, { decision: "reject" });
  const afterReject = await bookings.findOne({ _id: b1._id });
  expect("The REVIEWER rejects it → rejected, by Ali Reviewer; the booking is still booked", rejected.status === 200 && rejected.json?.approval?.status === "rejected" && rejected.json.approval.decidedBy?.name === "Ali Reviewer" && afterReject?.status === "booked", { r: rejected.json, booking: afterReject?.status });
  const again = await manager.call("POST", `/api/approvals/${one.id}`, { decision: "approve" });
  expect("Deciding it again (Approve after Reject) → 409 already_decided, still booked", again.status === 409 && again.json?.error?.code === "already_decided" && (await bookings.findOne({ _id: b1._id }))?.status === "booked", again);

  const toldNo = await updates(keyA, chat1);
  expect(
    "The customer's chat gets the answer: 'could not cancel… still booked', from Ali Reviewer; waiting is now false",
    toldNo.waiting === false && toldNo.messages.length === 1 && /could not cancel/i.test(toldNo.messages[0].text) && toldNo.messages[0].text.includes(b1.code) && toldNo.messages[0].author === "Ali Reviewer",
    toldNo,
  );

  // Approve.
  await cancelBooking.run(ctx(said), cancelBooking.input.parse({ code: b1.code, customerPhone: "0551234567" }));
  const req2 = (await approvals.findOne({ businessId: idA, bookingId: b1._id, status: "pending" }))!;
  expect("After a Reject the customer can ask again → a new waiting request", !!req2 && (await approvals.countDocuments({ businessId: idA })) === 2);
  const [p1, p2] = await Promise.all([manager.call("POST", `/api/approvals/${req2._id}`, { decision: "approve" }), ownerA.call("POST", `/api/approvals/${req2._id}`, { decision: "approve" })]);
  const statuses = [p1.status, p2.status].sort();
  const gone = await bookings.findOne({ _id: b1._id });
  expect(
    "Manager and owner press Approve at the SAME moment → one 200, one 409; the booking is cancelled once (by the customer, approved by a person)",
    statuses[0] === 200 && statuses[1] === 409 && gone?.status === "cancelled" && gone.cancelledBy === "customer" && !!gone.cancelledByUser,
    { statuses, gone: gone && { status: gone.status, by: gone.cancelledBy } },
  );
  const toldYes = await updates(keyA, chat1);
  expect("The customer's chat: 'is now cancelled'", toldYes.messages.length === 2 && /is now cancelled/.test(toldYes.messages[1].text) && toldYes.waiting === false, toldYes.messages);
  const inboxDoc = await conversations.findOne({ businessId: idA, publicId: chat1 });
  expect("The Inbox shows both answers as team messages", inboxDoc?.messages.filter((m) => m.role === "staff").length === 2 && inboxDoc.lastMessage.role === "staff", inboxDoc?.messages.map((m) => m.role));
  const done = (await ownerA.call("GET", "/api/approvals?filter=done")).json as ApprovalsResponse;
  expect("Decided list: 2 (approved, rejected), newest first; nothing waiting", done.approvals.map((a) => a.status).join() === "approved,rejected" && done.pendingCount === 0, done.approvals.map((a) => a.status));

  // ── 3. Arabic chat, and Approve when it can't run any more ──
  console.log("\n── Arabic answer, and a booking already gone (no AI) ──");
  const chat2 = cv();
  await saveQuestion({ businessId: idA, publicId: chat2 }, "أبغى ألغي حجزي", SITE);
  const b2 = await addBooking("+966557654321", chat2);
  const said2 = `ألغ الحجز ${b2.code} رقمي 0557654321`;
  await cancelBooking.run({ ...ctx(said2), conversationPublicId: chat2 }, cancelBooking.input.parse({ code: b2.code, customerPhone: "0557654321" }));
  const req3 = (await approvals.findOne({ businessId: idA, bookingId: b2._id, status: "pending" }))!;
  // Meanwhile someone cancels it from the Bookings page.
  await ownerA.call("POST", `/api/bookings/${b2._id}/cancel`);
  const late = await manager.call("POST", `/api/approvals/${req3._id}`, { decision: "approve" });
  const told2 = await updates(keyA, chat2);
  expect(
    "Approve after the booking was already cancelled → failed (already_cancelled); the Arabic chat is told in Arabic",
    late.status === 200 && late.json?.approval?.status === "failed" && late.json.approval.failReason === "already_cancelled" && /تعذّر إلغاء/.test(told2.messages[0]?.text ?? ""),
    { approval: late.json?.approval, told2 },
  );

  // ── 4. The real agent ───────────────────────────────────────
  console.log("\n── A customer asks to cancel in the website chat (real AI) ──");
  const chat3 = cv();
  const b3 = await addBooking("+966559876543");
  await bookings.updateOne({ _id: b3._id }, { $set: { conversationPublicId: chat3 } });
  const before = await approvals.countDocuments({ businessId: idA });
  const reply = await ask(keyA, chat3, `I can't come tomorrow. Please cancel my booking ${b3.code}, my mobile number is 0559876543.`);
  const b3After = await bookings.findOne({ _id: b3._id });
  const pending3 = await approvals.findOne({ businessId: idA, bookingId: b3._id, status: "pending" });
  expect(
    "The agent calls cancelBooking, the booking is NOT cancelled, a request waits, done.approvalRequested",
    !!reply.done?.tools.includes("cancelBooking") && reply.done.approvalRequested === true && b3After?.status === "booked" && !!pending3 && (await approvals.countDocuments({ businessId: idA })) === before + 1,
    { done: reply.done, status: b3After?.status },
  );
  expect(
    "The reply says it was sent to the team for approval, and doesn't claim it is cancelled",
    /team|approv/i.test(reply.text) && !/\b(has been|is now|is) cancell?ed\b/i.test(reply.text.replace(/not (been )?cancell?ed/gi, "")),
    reply.text,
  );
  const counted = (await manager.call("GET", "/api/approvals")).json as ApprovalsResponse;
  expect("The Approvals page counts it (1 waiting)", counted.pendingCount === 1, counted.pendingCount);
}

async function cleanup() {
  const ids = created.businessIds.filter(Boolean).map((id) => new ObjectId(id));
  const c = await collections();
  const q = { businessId: { $in: ids } };
  const conv = await c.conversations.deleteMany(q);
  const ap = await c.approvals.deleteMany(q);
  await Promise.all([c.chunks.deleteMany(q), c.agents.deleteMany(q), c.sessions.deleteMany(q), c.services.deleteMany(q), c.slots.deleteMany(q), c.bookings.deleteMany(q), c.actionLogs.deleteMany(q), c.invoices.deleteMany(q), c.leads.deleteMany(q)]);
  const u = await c.users.deleteMany({ $or: [q, { email: { $in: created.emails } }] });
  const b = await c.businesses.deleteMany({ _id: { $in: ids } });
  console.log(`\nCleaned up: ${b.deletedCount} businesses, ${u.deletedCount} users, ${conv.deletedCount} conversations, ${ap.deletedCount} approvals.`);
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
