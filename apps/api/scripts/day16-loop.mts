/**
 * Day 16 "done when" test: one message triggers check THEN book, and every
 * step is visible in the Action Log.
 *
 * Run with the API running (npm run dev):   npm run test:day16
 * Needs: GEMINI_API_KEY (free) for part 3.
 *
 * Part 1 (no AI): the loop itself, with a small fake model that plays a script:
 *   steps are numbered, times measured, bad input is reported, and a model
 *   that never stops calling tools is cut off but still answers.
 * Part 2 (no AI): made-up customer details are refused, masking, and the Action Log API (login, pages, isolation).
 * Part 3 (real AI): one chat message books a real slot in two logged steps.
 * Deletes everything it created at the end.
 */
import { randomBytes } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { createAIService, type AITool, type StreamEvent } from "@wakeel/ai";
import { addDays, localDateParts, maskPhones, readAgentEvents, type ActionLogEntry, type ActionLogResponse, type AgentDone, type AgentEvent } from "@wakeel/shared";
import { collections } from "../src/db/collections.js";
import { logToolCall } from "../src/services/actionLog.js";
import { createBooking } from "../src/tools/bookings.js";
import { wroteName, wrotePhone } from "../src/tools/saidByCustomer.js";

const API = (process.env.TEST_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
const DASHBOARD = "http://localhost:3000";
const SITE = "https://clinic-site.example";
const run = Date.now().toString(36);
const created = { businessIds: [] as string[], emails: [] as string[] };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
  /** Every entry of this business's log, oldest first. */
  async log(): Promise<ActionLogEntry[]> {
    return ((await this.call("GET", "/api/actions?limit=100")).json as ActionLogResponse).actions.reverse();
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

/** One chat message, as a new visitor of the website (or in the dashboard's test chat). */
async function ask(where: { key: string } | { owner: Browser }, text: string) {
  const [path, headers] =
    "key" in where
      ? [`/api/widget/${where.key}/chat`, { origin: SITE }]
      : ["/api/agent/chat", { origin: DASHBOARD, cookie: where.owner.cookie }];
  const conversationId = "key" in where ? `cv_${randomBytes(16).toString("base64url")}` : undefined;
  for (let i = 0; ; i++) {
    const res = await fetch(API + path, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers } as Record<string, string>,
      body: JSON.stringify({ messages: [{ role: "user", content: text }], conversationId }),
    });
    const out = { text: "", done: null as AgentDone | null, busy: false, conversationId };
    if (!res.headers.get("content-type")?.startsWith("text/event-stream")) out.busy = true;
    else
      await readAgentEvents(res.body!, (e: AgentEvent) => {
        if (e.event === "delta") out.text += e.data.text;
        else if (e.event === "done") out.done = e.data;
        else if (e.event === "error") out.busy = true;
      });
    if (!out.busy || i === 3) {
      console.log(`     👤 ${text}\n     🤖 ${oneLine(out.text).slice(0, 240)}  [tools: ${out.done?.tools.join(", ") || "none"}]`);
      return out;
    }
    console.log("     (AI busy: free quota, waiting 30 s)");
    await sleep(30_000);
  }
}

/** A fake model server (OpenAI format, like Ollama): `play` decides each turn. */
type Turn = { calls: [name: string, input: unknown][] } | { text: string };
async function fakeModel(play: (turn: number, body: any) => Turn) {
  const requests: any[] = [];
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => (raw += d)).on("end", () => {
      const body = JSON.parse(raw);
      requests.push(body);
      const turn = play(requests.length, body);
      const chunk = (delta: unknown, finish_reason: string | null = null) =>
        res.write(`data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", created: 1, model: "fake", choices: [{ index: 0, delta, finish_reason }] })}\n\n`);
      res.writeHead(200, { "content-type": "text/event-stream" });
      if ("text" in turn) {
        chunk({ role: "assistant", content: turn.text });
        chunk({}, "stop");
      } else {
        chunk({ role: "assistant", tool_calls: turn.calls.map(([name, input], index) => ({ index, id: `c${requests.length}_${index}`, type: "function", function: { name, arguments: JSON.stringify(input) } })) });
        chunk({}, "tool_calls");
      }
      res.end("data: [DONE]\n\n");
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const ai = createAIService({ provider: "ollama", ollama: { baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, model: "fake" } });
  return { ai, requests, close: () => server.close() };
}

type ToolEvent = Extract<StreamEvent, { type: "tool" }>;
async function runLoop(play: (turn: number, body: any) => Turn, maxSteps: number) {
  const tools: Record<string, AITool> = {
    check: { description: "free times", input: z.object({ date: z.string() }), run: async () => (await sleep(50), { free: ["17:00"] }) },
    book: { description: "book", input: z.object({ time: z.string() }), run: async (i: { time: string }) => ({ booked: true, time: i.time }) },
    broken: { description: "always fails", input: z.object({}), run: async () => { throw new Error("no luck"); } },
  };
  const model = await fakeModel(play);
  try {
    const events: StreamEvent[] = [];
    for await (const e of model.ai.stream([{ role: "user", content: "book it" }], { tools, maxSteps })) events.push(e);
    return { requests: model.requests, tools: events.filter((e): e is ToolEvent => e.type === "tool"), text: events.map((e) => (e.type === "text" ? e.text : "")).join("") };
  } finally {
    model.close();
  }
}

async function main() {
  const health = await (await fetch(`${API}/api/health`)).json();
  console.log(`Testing ${API} (version ${health.version}), chat ${health.ai?.provider}\n`);
  expect("Health reports version 0.16.0 or later", Number(String(health.version).split(".")[1]) >= 16, health.version);

  // ── 1. The loop, with a fake model ──────────────────────────
  console.log("\n── The agent loop (fake model) ──");
  const two = await runLoop((n) => (n === 1 ? { calls: [["check", { date: "d" }]] } : n === 2 ? { calls: [["book", { time: "17:00" }]] } : { text: "Booked!" }), 5);
  expect("check → book → answer: 3 model turns, tools at step 1 and step 2, then the text", two.requests.length === 3 && two.tools.map((t) => `${t.name}@${t.step}`).join() === "check@1,book@2" && two.text === "Booked!", two.tools);
  expect("The model SEES the first result before it acts again (observe)", JSON.stringify(two.requests[1].messages).includes("17:00"));
  expect("The time each tool took is measured", two.tools[0].ms >= 40 && two.tools[0].ms < 2000, two.tools[0].ms);

  const stubborn = await runLoop((_n, body) => (body.tool_choice === "none" ? { text: "Sorry, let me stop here." } : { calls: [["check", { date: "d" }]] }), 5);
  expect("A model that keeps calling tools is stopped at 5 turns, and the customer still gets a reply", stubborn.requests.length === 5 && stubborn.tools.length === 4 && stubborn.text.length > 0, { turns: stubborn.requests.length, text: stubborn.text });

  const mixed = await runLoop((n) => (n === 1 ? { calls: [["check", { date: "d" }], ["book", { time: 5 }], ["broken", {}]] } : { text: "ok" }), 5);
  const by = Object.fromEntries(mixed.tools.map((t) => [t.name, t]));
  expect("3 tools asked for together share step 1; refused input and a thrown error are reported as failed", mixed.tools.length === 3 && mixed.tools.every((t) => t.step === 1) && by.check.ok && !by.book.ok && !by.broken.ok && by.broken.error === "no luck", mixed.tools);

  // ── 2. Details the customer never wrote ─────────────────────
  console.log("\n── Made-up details ──");
  const phone = "+966551234567";
  expect("The number is found however it was typed (0551234567, 055 123 4567, +966…, Arabic digits)", ["0551234567", "it's 055 123-4567 thanks", "+966 55 123 4567", "رقمي ٠٥٥١٢٣٤٥٦٧"].every((t) => wrotePhone(t, phone)));
  expect("No number, or another number → not found", !wrotePhone("Book me at 18:00 on 2026-12-24", phone) && !wrotePhone("0557654321", phone));
  expect("The name is found in any case; a made-up one is not; Arabic name in Latin letters is accepted", wroteName("i'm sara ahmed", "Sara Ahmed") && !wroteName("Book me a cleaning please", "John Smith") && wroteName("اسمي خالد علي", "Khalid Ali") && wroteName("اسمي خالد علي", "خالد علي"));

  // ── 3. Masking and the API ──────────────────────────────────
  console.log("\n── Masking ──");
  const masked = maskPhones({ customerPhone: "+966551234567", notes: "call 055 123 4567 or ٠٥٥١٢٣٤٥٦٧", nested: [{ mobile: "12345" }] });
  expect("Phone numbers are hidden (fields, free text, Arabic digits, nested), last 4 kept", JSON.stringify(masked) === JSON.stringify({ customerPhone: "•••4567", notes: "call •••4567 or •••٤٥٦٧", nested: [{ mobile: "•••2345" }] }), masked);
  const plain = { date: "2026-12-24", time: "17:00", code: "BK-7Q4M2X", serviceId: "665512345678901234567890", days: 3, ok: true, none: null };
  expect("Dates, times, booking codes, ids and numbers are NOT touched", JSON.stringify(maskPhones(plain)) === JSON.stringify(plain), maskPhones(plain));

  console.log("\n── Action Log API ──");
  const PASS = randomBytes(12).toString("base64url");
  const ownerA = new Browser();
  const regA = await ownerA.call("POST", "/api/auth/register", { businessName: "Loop Dental", name: "Sara A", email: email("l-owner-a"), password: PASS });
  created.businessIds.push(regA.json?.business?.id);
  const ownerB = new Browser();
  const regB = await ownerB.call("POST", "/api/auth/register", { businessName: "Loop Cafe", name: "Omar B", email: email("l-owner-b"), password: PASS });
  created.businessIds.push(regB.json?.business?.id);
  const revEmail = email("l-reviewer");
  await ownerA.call("POST", "/api/team", { name: "Ali Reviewer", email: revEmail, role: "reviewer", password: PASS });
  const reviewer = new Browser();
  await reviewer.call("POST", "/api/auth/login", { email: revEmail, password: PASS });
  const key = (await ownerA.call("GET", "/api/business/widget")).json?.widget?.key as string;
  expect("Setup: 2 businesses, a reviewer, a widget key", regA.status === 201 && regB.status === 201 && !!reviewer.cookie && !!key);
  const idA = new ObjectId(regA.json.business.id as string);

  const { actionLogs } = await collections();
  const ref = { businessId: idA, runId: new ObjectId(), channel: "test" as const };
  const raw = 'Invalid input for tool createBooking: Value: {"customerName":"Sara Ahmed","customerPhone":"0551234567"}.\nError message: customerPhone is wrong';
  await logToolCall(ref, { type: "tool", name: "createBooking", input: { customerPhone: "0551234567" }, ok: false, error: raw, step: 1, ms: 0 });
  const failedCall = (await ownerA.log())[0];
  expect("A failed call is saved with its reason, without the raw input or the phone number", failedCall?.ok === false && failedCall.output === null && /customerPhone is wrong/.test(failedCall.error ?? "") && !/Sara|0551234567/.test(JSON.stringify(failedCall)), failedCall);

  for (let i = 2; i <= 5; i++) await logToolCall(ref, { type: "tool", name: "checkAvailability", input: { i }, ok: true, output: {}, step: i, ms: 1 });
  const seen: string[] = [];
  let cursor: string | null = null;
  let pages = 0;
  do {
    const r = await ownerA.call("GET", `/api/actions?limit=2${cursor ? `&cursor=${cursor}` : ""}`);
    const page = r.json as ActionLogResponse;
    seen.push(...page.actions.map((a) => String(a.step)));
    cursor = page.nextCursor;
    pages++;
  } while (cursor && pages < 10);
  expect("Pages of 2 over 5 entries: 3 pages, newest first, none twice or missing", pages === 3 && seen.join() === "5,4,3,2,1", { pages, seen });
  const anon = await new Browser().call("GET", "/api/actions");
  const badQuery = await ownerA.call("GET", "/api/actions?limit=0");
  const badCursor = await ownerA.call("GET", "/api/actions?cursor=nope");
  expect("No login → 401, bad limit → 400, bad cursor → 400", anon.status === 401 && badQuery.status === 400 && badCursor.status === 400, [anon.status, badQuery.status, badCursor.status]);
  expect("A reviewer can read the log (5); another business sees nothing", (await reviewer.log()).length === 5 && (await ownerB.log()).length === 0);
  const fields = Object.keys(failedCall ?? {});
  expect("No internal fields in the API (businessId, conversation id)", !fields.includes("businessId") && !fields.includes("conversationPublicId"), fields);
  await actionLogs.deleteMany({ businessId: idA });

  // ── 4. The real agent ───────────────────────────────────────
  console.log("\n── One message: check, then book (real AI) ──");
  await ownerA.call("POST", "/api/bookings/services", { name: "Teeth cleaning", description: "", durationMinutes: 30, priceHalalas: 15000, active: true });
  const today = localDateParts(new Date()).date;
  let D = addDays(today, 3);
  while (new Date(`${D}T12:00:00Z`).getUTCDay() === 5) D = addDays(D, 1);
  const { bookings } = await collections();

  // The model's worst case, without the model: valid-looking details the customer never gave.
  const service = await (await collections()).services.findOne({ businessId: idA });
  const invented = (await createBooking.run(
    { businessId: idA, now: new Date(), channel: "test", customerText: `Book me a teeth cleaning on ${D} at 18:00 please.` },
    createBooking.input.parse({ serviceId: service!._id.toHexString(), date: D, time: "18:00", customerName: "John Smith", customerPhone: "0500000000" }),
  )) as any;
  expect("createBooking with an invented name and number → missing_details, nothing booked", invented.booked === false && invented.reason === "missing_details" && /full name and mobile/.test(invented.message) && (await bookings.countDocuments({ businessId: idA })) === 0, invented);

  const one = await ask({ key }, `Please book a teeth cleaning on ${D} at 17:00. My name is Sara Ahmed and my mobile is 0551234567.`);
  const booking = await bookings.findOne({ businessId: idA, customerPhone: "+966551234567" });
  expect(`ONE message with every detail → a real booking on ${D} at 17:00, and the reply has its code`, booking?.date === D && booking.time === "17:00" && one.text.includes(booking.code), { booking, text: one.text });
  const log = await ownerA.log();
  const [check, book] = [log.find((a) => a.tool === "checkAvailability"), log.find((a) => a.tool === "createBooking")];
  expect("The log shows both steps in order: checkAvailability, then createBooking, in one run", !!check && !!book && check.runId === book.runId && check.step < book.step && check.ok && book.ok, log);
  expect("Each entry has the input, the result, the time taken and the channel", (book?.input as any)?.time === "17:00" && (book?.output as any)?.code === booking?.code && (check?.output as any)?.days?.length > 0 && !!book && book.ms > 0 && book.channel === "widget", book);
  expect("The customer's number is nowhere in the log", log.length > 0 && !/551234567/.test(JSON.stringify(log)), log);
  const doc = await actionLogs.findOne({ businessId: idA, tool: "createBooking" });
  expect("The saved entry remembers which website chat it came from", doc?.conversationPublicId === one.conversationId, doc?.conversationPublicId);

  const taken = await ask({ key }, `Please book a teeth cleaning on ${D} at 17:00. My name is Omar Ali and my mobile is 0557654321.`);
  expect("The same time again, all in one message → nothing booked (no other time is chosen for the customer)", (await bookings.countDocuments({ businessId: idA })) === 1 && !/BK-\w{6}/.test(taken.text), taken.text);

  const before = await bookings.countDocuments({ businessId: idA });
  for (const time of ["18:00", "19:00", "20:00"]) {
    const missing = await ask({ key }, `Book me a teeth cleaning on ${D} at ${time} please.`);
    expect(`Name and mobile missing (${time}) → not booked, the agent asks`, (await bookings.countDocuments({ businessId: idA })) === before && /name|mobile|phone/i.test(missing.text) && !/BK-\w{6}/.test(missing.text), missing.text);
  }

  const count = (await ownerA.log()).length;
  await ask({ owner: ownerA }, "Are you open on Friday?");
  const test = (await ownerA.log()).slice(count);
  expect("The dashboard's test chat is logged too, marked 'test'", test.length > 0 && test.every((a) => a.channel === "test" && a.tool === "getBusinessHours"), test);
}

async function cleanup() {
  const ids = created.businessIds.filter(Boolean).map((id) => new ObjectId(id));
  const c = await collections();
  const q = { businessId: { $in: ids } };
  await Promise.all([c.conversations.deleteMany(q), c.chunks.deleteMany(q), c.agents.deleteMany(q), c.sessions.deleteMany(q), c.services.deleteMany(q), c.slots.deleteMany(q), c.bookings.deleteMany(q)]);
  await Promise.all([c.invoices.deleteMany(q), c.leads.deleteMany(q)]); // Day 17
  const a = await c.actionLogs.deleteMany(q);
  const u = await c.users.deleteMany({ $or: [q, { email: { $in: created.emails } }] });
  const b = await c.businesses.deleteMany({ _id: { $in: ids } });
  console.log(`\nCleaned up: ${b.deletedCount} businesses, ${u.deletedCount} users, ${a.deletedCount} log entries.`);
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
