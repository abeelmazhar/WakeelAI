/**
 * Day 13 "done when" test: asking "are you open on Friday?" makes the agent
 * CALL a tool (getBusinessHours) and answer correctly from the business's
 * real settings.
 *
 * Run with the API running (npm run dev):   npm run test:day13
 * Needs: GEMINI_API_KEY (free) for the chat part.
 *
 * Part 1 runs the tool directly (no AI): the registry, input checks (zod),
 * the hours it returns (weekly + a special closed day), "open now", and that
 * each business only ever gets its own hours.
 * Part 2 asks the real agent through the website widget: the tool is called
 * for hours questions (English and Arabic), NOT for an FAQ question or an
 * unrelated one, and the Inbox records which tool was used.
 * Deletes everything it created at the end.
 */
import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { readAgentEvents, type AgentDone, type AgentEvent, type BusinessProfile, type ConversationDetail } from "@wakeel/shared";
import { collections } from "../src/db/collections.js";
import { TOOLS, toolsFor } from "../src/tools/registry.js";
import { getBusinessHours } from "../src/tools/businessHours.js";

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

/** A visitor asks one question on the website (retries when the free AI quota is busy). */
async function ask(key: string, question: string, conversationId?: string) {
  for (let i = 0; ; i++) {
    const res = await fetch(`${API}/api/widget/${key}/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: SITE },
      body: JSON.stringify({ messages: [{ role: "user", content: question }], ...(conversationId && { conversationId }) }),
    });
    const out = { status: res.status, text: "", toolEvents: [] as { name: string; ok: boolean }[], done: null as AgentDone | null, error: null as unknown, json: null as any };
    if (!res.headers.get("content-type")?.startsWith("text/event-stream")) out.json = await res.json().catch(() => null);
    else
      await readAgentEvents(res.body!, (e: AgentEvent) => {
        if (e.event === "delta") out.text += e.data.text;
        else if (e.event === "tool") out.toolEvents.push(e.data);
        else if (e.event === "done") out.done = e.data;
        else if (e.event === "error") out.error = e.data;
      });
    const busy = out.json?.error?.code === "ai_busy" || !!out.error;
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
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/** Friday closed, every other day 09:00–17:00, and one special closed day. */
const day = { open: true, shifts: [{ from: "09:00", to: "17:00" }] };
const HOURS_A = { sun: day, mon: day, tue: day, wed: day, thu: day, fri: { open: false, shifts: [] }, sat: day };
const INVENTORY_DAY = "2027-01-04"; // a Monday
/** Business B: open every day, evenings only. */
const eve = { open: true, shifts: [{ from: "18:00", to: "23:00" }] };
const HOURS_B = { sun: eve, mon: eve, tue: eve, wed: eve, thu: eve, fri: eve, sat: eve };

async function main() {
  const health = await (await fetch(`${API}/api/health`)).json();
  console.log(`Testing ${API} (version ${health.version}), chat ${health.ai?.provider}\n`);
  expect("Health reports version 0.13.0 or later", Number(String(health.version).split(".")[1]) >= 13, health.version);

  // ── Setup: two businesses with different hours ──────────────
  const PASS = randomBytes(12).toString("base64url");
  const ownerA = new Browser();
  const regA = await ownerA.call("POST", "/api/auth/register", { businessName: "Tools Dental", name: "Sara A", email: email("t-owner-a"), password: PASS });
  created.businessIds.push(regA.json?.business?.id);
  const ownerB = new Browser();
  const regB = await ownerB.call("POST", "/api/auth/register", { businessName: "Tools Cafe", name: "Omar B", email: email("t-owner-b"), password: PASS });
  created.businessIds.push(regB.json?.business?.id);

  const setHours = async (who: Browser, weeklyHours: unknown, specialPeriods: unknown[] = []) => {
    const p = (await who.call("GET", "/api/business")).json?.business as BusinessProfile;
    const { id, slug, logoUrl, timezone, createdAt, updatedAt, ...settings } = p;
    return who.call("PUT", "/api/business", { ...settings, weeklyHours, specialPeriods });
  };
  const putA = await setHours(ownerA, HOURS_A, [{ id: "inv", kind: "custom", label: "Inventory day", startDate: INVENTORY_DAY, endDate: INVENTORY_DAY, closed: true, shifts: [] }]);
  const putB = await setHours(ownerB, HOURS_B);
  const faq = await ownerA.call("POST", "/api/knowledge/faqs", { question: "Is there parking at the clinic?", answer: "Yes, free parking is available in the basement of the building." });
  const keyA = (await ownerA.call("GET", "/api/business/widget")).json?.widget?.key as string;
  expect("Setup: 2 businesses with different hours, an FAQ, a widget key", regA.status === 201 && regB.status === 201 && putA.status === 200 && putB.status === 200 && faq.status === 201 && !!keyA, { putA: putA.json, putB: putB.json });
  const idA = new ObjectId(regA.json.business.id as string);
  const idB = new ObjectId(regB.json.business.id as string);

  // ── 1. The registry and the tool, without AI ───────────────
  console.log("\n── The tool, run directly ──");
  expect("The registry lists getBusinessHours, with a description and a zod input", TOOLS.some((t) => t.name === "getBusinessHours" && t.description.length > 50 && typeof t.input.safeParse === "function"));
  const bound = toolsFor({ businessId: idA, now: new Date(), channel: "test", customerText: null });
  expect("toolsFor() gives the model one entry per tool, by name", Object.keys(bound).join() === TOOLS.map((t) => t.name).join());

  const parse = (v: unknown) => getBusinessHours.input.safeParse(v);
  expect("Input: nothing is fine (today, 7 days)", parse({}).success);
  expect("Input: a weekday name instead of a date → rejected", !parse({ from: "Friday" }).success);
  expect("Input: an impossible date (2026-02-30) → rejected", !parse({ from: "2026-02-30" }).success);
  expect("Input: 0 or 15 days → rejected", !parse({ days: 0 }).success && !parse({ days: 15 }).success);
  const sneaky = parse({ businessId: idB.toHexString(), days: 2 });
  expect("Input has no businessId: a model can't ask for another business (unknown keys are dropped)", sneaky.success && !("businessId" in sneaky.data));

  // A Tuesday morning in Riyadh: 2026-12-15 10:30 (UTC+3).
  const tuesdayMorning = new Date("2026-12-15T07:30:00Z");
  const a = (await getBusinessHours.run({ businessId: idA, now: tuesdayMorning }, { days: 7 })) as any;
  const fri = a.days.find((d: any) => d.date === "2026-12-18");
  expect("Today is reported in Saudi time (Tue 2026-12-15, 10:30)", a.now.date === "2026-12-15" && a.now.day === "tue" && a.now.time === "10:30", a.now);
  expect("Open now on a Tuesday at 10:30 → true", a.now.openNow === true, a.now);
  expect("7 days from today; Friday 2026-12-18 is closed", a.days.length === 7 && fri?.day === "fri" && fri.open === false && fri.shifts.length === 0, a.days);
  expect("Monday 2026-12-21 is 09:00–17:00", JSON.stringify(a.days.find((d: any) => d.date === "2026-12-21")?.shifts) === JSON.stringify([{ from: "09:00", to: "17:00" }]));
  const evening = (await getBusinessHours.run({ businessId: idA, now: new Date("2026-12-15T16:00:00Z") }, {})) as any;
  expect("Open now at 19:00 the same day → false (closes 17:00)", evening.now.openNow === false, evening.now);
  const special = (await getBusinessHours.run({ businessId: idA, now: tuesdayMorning }, { from: INVENTORY_DAY, days: 1 })) as any;
  expect("A special period wins: Monday 2027-01-04 is closed for 'Inventory day'", special.days[0].open === false && special.days[0].specialHours === "Inventory day", special.days);
  const tooFar = await getBusinessHours.run({ businessId: idA, now: tuesdayMorning }, { from: "2030-01-01" }).then(() => null, (e: Error) => e.message);
  expect("More than a year ahead → the tool refuses (the error goes back to the model)", !!tooFar && /days ahead/.test(tooFar), tooFar);
  const b = (await getBusinessHours.run({ businessId: idB, now: tuesdayMorning }, { days: 1 })) as any;
  expect("Business B's tool returns B's hours (18:00–23:00), not A's", b.days[0].shifts[0]?.from === "18:00" && b.now.openNow === false, b.days);

  // ── 2. The real agent decides when to call it ──────────────
  console.log("\n── The agent (real AI) ──");
  for (let i = 0; i < 20; i++) {
    if ((await ownerA.call("POST", "/api/knowledge/search", { query: "parking" })).json?.results?.length) break;
    await sleep(1500);
  }
  const cv = newCv();
  const q1 = await ask(keyA, "Are you open on Friday?", cv);
  console.log(`     → ${oneLine(q1.text)}`);
  expect("'Are you open on Friday?' → the agent calls getBusinessHours", q1.toolEvents.some((e) => e.name === "getBusinessHours" && e.ok) && !!q1.done?.tools.includes("getBusinessHours"), q1);
  expect("…and answers correctly: closed on Friday", !!q1.done?.answered && /closed|not open|aren'?t open|are not open|\bno\b/i.test(q1.text), q1.text);
  expect("…without inventing an opening time for Friday", !/\b(9|09)(:00)?\s*(am|a\.m\.)/i.test(q1.text) || /closed/i.test(q1.text), q1.text);

  const q2 = await ask(keyA, "What time do you close on Monday?");
  console.log(`     → ${oneLine(q2.text)}`);
  expect("'What time do you close on Monday?' → tool, and says 5 PM", !!q2.done?.tools.includes("getBusinessHours") && /\b5(:00)?\s*(pm|p\.m\.)|17:00/i.test(q2.text), q2.text);

  const q3 = await ask(keyA, "هل أنتم مفتوحون يوم الجمعة؟");
  console.log(`     → ${oneLine(q3.text)}`);
  expect("Arabic: 'هل أنتم مفتوحون يوم الجمعة؟' → tool, Arabic reply saying closed", !!q3.done?.tools.includes("getBusinessHours") && /[؀-ۿ]/.test(q3.text) && /مغلق|نغلق|لا[ ،,]|لسنا|إجازة|عطلة|مقفل/.test(q3.text), q3.text);

  const q4 = await ask(keyA, "Is there parking at the clinic?");
  console.log(`     → ${oneLine(q4.text)}`);
  expect("An FAQ question → answered from the FAQ with a citation, NO tool", !!q4.done?.answered && q4.done.citations.length > 0 && q4.done.tools.length === 0, { text: q4.text, done: q4.done });

  const q5 = await ask(keyA, "Do you sell car tyres?");
  console.log(`     → ${oneLine(q5.text)}`);
  expect("Unrelated question → 'I don't know', no tool", q5.done?.answered === false && q5.done.tools.length === 0, { text: q5.text, done: q5.done });

  // ── 3. The Inbox shows that a tool was used ────────────────
  const list = await ownerA.call("GET", "/api/conversations");
  const conv = list.json?.conversations?.[0];
  const detail = (await ownerA.call("GET", `/api/conversations/${conv?.id}`)).json?.conversation as ConversationDetail | undefined;
  const reply = detail?.messages.find((m) => m.role === "assistant");
  expect("The saved reply records the tool (Inbox: 'Checked your opening hours')", JSON.stringify(reply?.tools) === JSON.stringify(["getBusinessHours"]), reply);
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
