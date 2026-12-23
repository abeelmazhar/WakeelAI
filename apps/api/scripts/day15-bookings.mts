/**
 * Day 15 "done when" test: the agent books a real slot from a chat message.
 *
 * Run with the API running (npm run dev):   npm run test:day15
 * Needs: GEMINI_API_KEY (free) for the chat part.
 *
 * Part 1 (no AI):
 *   - the time maths (slot starts, overnight shifts, Saudi time → UTC)
 *   - the services API (validation, roles, isolation)
 *   - the booking tools called directly: free times, a booking holds its
 *     slots, no double booking (also 5 customers racing for one time), no
 *     overlap, outside the hours, too soon, too far, the per-phone limit,
 *     cancel needs code + phone, a cancel frees the time
 *   - the bookings API (lists, roles, staff cancel, isolation)
 * Part 2 (real AI, through the website widget, with a conversation):
 *   book from chat messages, cancel from a chat message, refuse a closed
 *   time, refuse a stranger's cancel, Arabic, and no booking tools for a
 *   business without services.
 * Deletes everything it created at the end.
 */
import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import {
  BOOKING_CODE_PATTERN,
  addDays,
  freeTimes,
  hoursOn,
  localDateParts,
  readAgentEvents,
  saudiTime,
  slotStarts,
  type AgentDone,
  type AgentEvent,
  type AgentMessage,
  type HoursForDate,
} from "@wakeel/shared";
import { collections } from "../src/db/collections.js";
import { cancelBooking, checkAvailability, createBooking } from "../src/tools/bookings.js";
import { decide } from "../src/services/approvals.js";
import type { ToolContext } from "../src/tools/types.js";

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
}

/** A website chat: keeps the history like the widget does, and saves to the Inbox (conversationId). */
class Chat {
  history: AgentMessage[] = [];
  id = `cv_${randomBytes(16).toString("base64url")}`;
  constructor(private key: string) {}
  async say(text: string) {
    this.history.push({ role: "user", content: text });
    for (let i = 0; ; i++) {
      const res = await fetch(`${API}/api/widget/${this.key}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: SITE },
        body: JSON.stringify({ messages: this.history, conversationId: this.id }),
      });
      const out = { status: res.status, text: "", done: null as AgentDone | null, error: null as unknown, json: null as any };
      if (!res.headers.get("content-type")?.startsWith("text/event-stream")) out.json = await res.json().catch(() => null);
      else
        await readAgentEvents(res.body!, (e: AgentEvent) => {
          if (e.event === "delta") out.text += e.data.text;
          else if (e.event === "done") out.done = e.data;
          else if (e.event === "error") out.error = e.data;
        });
      const busy = out.json?.error?.code === "ai_busy" || !!out.error;
      if (!busy || i === 3) {
        if (out.text) this.history.push({ role: "assistant", content: out.text });
        console.log(`     👤 ${text}\n     🤖 ${oneLine(out.text).slice(0, 260)}  [tools: ${out.done?.tools.join(", ") || "none"}]`);
        return out;
      }
      console.log("     (AI busy: free quota, waiting 30 s)");
      await sleep(30_000);
    }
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
const isArabic = (s: string) => (s.match(/[؀-ۿ]/g)?.length ?? 0) > s.replace(/\s/g, "").length / 2;
const WEEKDAY = { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" } as const;

/** The default hours (Day 6): split shifts 09–13 and 16–22, Friday 16–22 only. */
const shifts = (date: string): HoursForDate => {
  const fri = new Date(`${date}T12:00:00Z`).getUTCDay() === 5;
  return { date, day: "sun", open: true, shifts: fri ? [{ from: "16:00", to: "22:00" }] : [{ from: "09:00", to: "13:00" }, { from: "16:00", to: "22:00" }] };
};

async function main() {
  const health = await (await fetch(`${API}/api/health`)).json();
  console.log(`Testing ${API} (version ${health.version}), chat ${health.ai?.provider}\n`);
  expect("Health reports version 0.15.0 or later", Number(String(health.version).split(".")[1]) >= 15, health.version);

  // ── 0. The time maths (pure functions) ──────────────────────
  console.log("\n── Time maths ──");
  const evening: HoursForDate = { date: "2026-12-20", day: "sun", open: true, shifts: [{ from: "16:00", to: "22:00" }] };
  const s60 = slotStarts(evening, 60);
  expect("A 60-min service in a 16:00–22:00 shift can start 16:00, 16:30 … 21:00 (11 times)", s60.length === 11 && s60[0] === 960 && s60.at(-1) === 1260, s60);
  const night: HoursForDate = { date: "2027-02-20", day: "sat", open: true, shifts: [{ from: "21:00", to: "02:00" }] };
  const sn = slotStarts(night, 120);
  expect("Overnight shift 21:00–02:00, 120 min: starts 21:00 … 23:30, none after midnight (ambiguous day)", sn.length === 6 && sn[0] === 1260 && sn.at(-1) === 1410, sn);
  expect("Saudi time is UTC+3: 2026-12-20 16:30 → 13:30Z", saudiTime("2026-12-20", 990).toISOString() === "2026-12-20T13:30:00.000Z");
  const taken = new Set([saudiTime("2026-12-20", 1020).getTime()]); // 17:00 reserved
  const ft = freeTimes(evening, 60, taken, new Date("2026-12-01T00:00:00Z"));
  expect("A reserved 17:00 blocks a 60-min start at 16:30 and 17:00, not 16:00 or 17:30", ft.includes("16:00") && !ft.includes("16:30") && !ft.includes("17:00") && ft.includes("17:30"), ft);
  const soon = freeTimes(evening, 30, new Set(), saudiTime("2026-12-20", 1000)); // now = 16:40
  expect("1 hour's notice: at 16:40 the first free time is 17:40 → 18:00", soon[0] === "18:00", soon.slice(0, 3));

  // ── Setup ───────────────────────────────────────────────────
  const PASS = randomBytes(12).toString("base64url");
  const ownerA = new Browser();
  const regA = await ownerA.call("POST", "/api/auth/register", { businessName: "Booking Dental", name: "Sara A", email: email("k-owner-a"), password: PASS });
  created.businessIds.push(regA.json?.business?.id);
  const ownerB = new Browser();
  const regB = await ownerB.call("POST", "/api/auth/register", { businessName: "Booking Cafe", name: "Omar B", email: email("k-owner-b"), password: PASS });
  created.businessIds.push(regB.json?.business?.id);
  const revEmail = email("k-reviewer");
  await ownerA.call("POST", "/api/team", { name: "Ali Reviewer", email: revEmail, role: "reviewer", password: PASS });
  const reviewer = new Browser();
  const revLogin = await reviewer.call("POST", "/api/auth/login", { email: revEmail, password: PASS });
  const keyA = (await ownerA.call("GET", "/api/business/widget")).json?.widget?.key as string;
  const keyB = (await ownerB.call("GET", "/api/business/widget")).json?.widget?.key as string;
  expect("Setup: 2 businesses, a reviewer, widget keys", regA.status === 201 && regB.status === 201 && revLogin.status === 200 && !!keyA && !!keyB);
  const idA = new ObjectId(regA.json.business.id as string);
  const idB = new ObjectId(regB.json.business.id as string);

  // ── 1. Services API ─────────────────────────────────────────
  console.log("\n── Services API ──");
  const cleaningIn = { name: "Teeth cleaning", description: "Scaling and polishing", durationMinutes: 30, priceHalalas: 15000, active: true };
  const c1 = await ownerA.call("POST", "/api/bookings/services", cleaningIn);
  const c2 = await ownerA.call("POST", "/api/bookings/services", { name: "Implant consultation", description: "", durationMinutes: 60, priceHalalas: null, active: true });
  const c3 = await ownerA.call("POST", "/api/bookings/services", { name: "Whitening", description: "", durationMinutes: 90, priceHalalas: 120000, active: false });
  expect("Owner adds 3 services (one not bookable)", c1.status === 201 && c2.status === 201 && c3.status === 201 && c1.json?.service?.priceHalalas === 15000, [c1.status, c2.status, c3.status]);
  const cleaning = c1.json.service.id as string;
  const consult = c2.json.service.id as string;
  const whitening = c3.json.service.id as string;

  const bad = [
    { name: "a 45-minute length (not 30-minute steps)", body: { ...cleaningIn, durationMinutes: 45 }, field: "durationMinutes" },
    { name: "a 5-hour length", body: { ...cleaningIn, durationMinutes: 300 }, field: "durationMinutes" },
    { name: "an empty name", body: { ...cleaningIn, name: " " }, field: "name" },
    { name: "a name with < >", body: { ...cleaningIn, name: "<b>Cleaning</b>" }, field: "name" },
    { name: "a price with fractions of a halala", body: { ...cleaningIn, priceHalalas: 150.5 }, field: "priceHalalas" },
    { name: "a negative price", body: { ...cleaningIn, priceHalalas: -100 }, field: "priceHalalas" },
  ];
  for (const b of bad) {
    const r = await ownerA.call("POST", "/api/bookings/services", b.body);
    expect(`Refused: ${b.name} → 400 on "${b.field}"`, r.status === 400 && r.json?.error?.details?.some((d: { field: string }) => d.field === b.field), r.json);
  }
  const revAdd = await reviewer.call("POST", "/api/bookings/services", cleaningIn);
  const revList = await reviewer.call("GET", "/api/bookings/services");
  expect("Reviewer can list services (3) but not add one (403)", revList.json?.services?.length === 3 && revAdd.status === 403, [revList.json?.services?.length, revAdd.status]);
  const bList = await ownerB.call("GET", "/api/bookings/services");
  const bEdit = await ownerB.call("PUT", `/api/bookings/services/${cleaning}`, { ...cleaningIn, priceHalalas: 1 });
  const bDel = await ownerB.call("DELETE", `/api/bookings/services/${cleaning}`);
  expect("Another business sees none of them, and can't edit (404) or delete (404) them", bList.json?.services?.length === 0 && bEdit.status === 404 && bDel.status === 404, [bList.json?.services?.length, bEdit.status, bDel.status]);
  const bServ = await ownerB.call("POST", "/api/bookings/services", { ...cleaningIn, name: "Coffee tasting" });
  const bServiceId = bServ.json?.service?.id as string;

  // ── 2. The tools, called directly ───────────────────────────
  console.log("\n── Booking tools (no AI) ──");
  const now = new Date();
  const today = localDateParts(now).date;
  // A day 3+ days ahead that has the split shifts (not a Friday).
  let D = addDays(today, 3);
  while (new Date(`${D}T12:00:00Z`).getUTCDay() === 5) D = addDays(D, 1);
  const ctxA: ToolContext = { businessId: idA, now, channel: "test", customerText: null };
  const ctxB: ToolContext = { businessId: idB, now, channel: "test", customerText: null };
  const avail = (await checkAvailability.run(ctxA, { serviceId: cleaning, date: D })) as any;
  const expected = freeTimes(shifts(D), 30, new Set(), now);
  expect(`checkAvailability(${D}): every half hour of both shifts is free (${expected.length} times)`, avail.days?.[0]?.times?.join() === expected.join() && avail.service.price === "150 SAR", avail.days?.[0]);
  const wrongBiz = await checkAvailability.run(ctxA, { serviceId: bServiceId, date: D }).then(() => "ran", (e: Error) => e.message);
  expect("A service id from ANOTHER business → 'unknown service' (the business comes from the server)", /unknown service/.test(wrongBiz), wrongBiz);
  const inactive = await checkAvailability.run(ctxA, { serviceId: whitening, date: D }).then(() => "ran", (e: Error) => e.message);
  expect("A service that isn't bookable → 'unknown service'", /unknown service/.test(inactive), inactive);
  const far = await checkAvailability.run(ctxA, { serviceId: cleaning, date: addDays(today, 90) }).then(() => "ran", (e: Error) => e.message);
  expect("90 days ahead → refused (60 days max)", /at most 60 days/.test(far), far);
  const badInput = createBooking.input.safeParse({ serviceId: cleaning, date: D, time: "5pm", customerName: "Sara", customerPhone: "12345" });
  expect("Bad input (time '5pm', phone '12345') never reaches the code: zod refuses it", !badInput.success && badInput.error.issues.length >= 2, badInput.error?.issues.map((i) => i.path.join(".")));

  // The AI SDK checks the input with the zod schema BEFORE run(); here we do it ourselves.
  const bookA = (input: Record<string, string>) => createBooking.run(ctxA, createBooking.input.parse(input)) as Promise<any>;
  const sara = { customerName: "Sara Ahmed", customerPhone: "0551234567" };
  const b1 = (await bookA({ serviceId: consult, date: D, time: "17:00", ...sara })) as any;
  const { slots, bookings } = await collections();
  const b1Doc = b1.booked ? await bookings.findOne({ businessId: idA, code: b1.code }) : null;
  const b1Slots = b1Doc ? await slots.countDocuments({ bookingId: b1Doc._id }) : 0;
  expect("createBooking: a 60-min consultation at 17:00 → booked, code like BK-XXXXXX, holds 2 slots", b1.booked === true && BOOKING_CODE_PATTERN.test(b1.code) && b1Slots === 2, { b1, b1Slots });
  expect("The phone was normalised (+966…) and the booking remembers it came from the test chat", b1Doc?.customerPhone === "+966551234567" && b1Doc.channel === "test", b1Doc && { phone: b1Doc.customerPhone, channel: b1Doc.channel });

  const again = (await bookA({ serviceId: cleaning, date: D, time: "17:30", customerName: "Omar Ali", customerPhone: "0557654321" })) as any;
  expect("17:30 (inside the 17:00–18:00 booking) → booked: false, slot_taken, with other free times", again.booked === false && again.reason === "slot_taken" && again.otherFreeTimesThatDay?.length > 0 && !again.otherFreeTimesThatDay.includes("17:30"), again);
  const overlap = (await bookA({ serviceId: consult, date: D, time: "16:30", customerName: "Omar Ali", customerPhone: "0557654321" })) as any;
  const leftover = await slots.countDocuments({ businessId: idA });
  expect("A 60-min booking at 16:30 overlaps 17:00 → refused, and the 16:30 slot it grabbed first is released", overlap.booked === false && overlap.reason === "slot_taken" && leftover === 2, { overlap, leftover });

  const racers = await Promise.all(
    ["0550000001", "0550000002", "0550000003", "0550000004", "0550000005"].map((p, i) => bookA({ serviceId: cleaning, date: D, time: "19:00", customerName: `Racer ${i}`, customerPhone: p })),
  );
  const winners = racers.filter((r: any) => r.booked).length;
  expect("5 customers book 19:00 at the SAME moment → exactly 1 succeeds (the unique index)", winners === 1, racers);

  const closed = (await bookA({ serviceId: cleaning, date: D, time: "14:00", customerName: "Omar Ali", customerPhone: "0557654321" })) as any;
  const offMark = (await bookA({ serviceId: cleaning, date: D, time: "16:15", customerName: "Omar Ali", customerPhone: "0557654321" })) as any;
  const late = (await bookA({ serviceId: consult, date: D, time: "21:30", customerName: "Omar Ali", customerPhone: "0557654321" })) as any;
  expect("14:00 (between shifts), 16:15 (not on a 30-min mark), 60 min at 21:30 (ends after closing) → not_open", [closed, offMark, late].every((r) => r.booked === false && r.reason === "not_open"), [closed.reason, offMark.reason, late.reason]);
  const past = (await bookA({ serviceId: cleaning, date: addDays(today, -1), time: "17:00", customerName: "Omar Ali", customerPhone: "0557654321" })) as any;
  expect("Yesterday → date_not_allowed", past.booked === false && past.reason === "date_not_allowed", past);

  const lim1 = (await bookA({ serviceId: cleaning, date: D, time: "20:00", ...sara })) as any;
  const lim2 = (await bookA({ serviceId: cleaning, date: D, time: "20:30", ...sara })) as any;
  const lim3 = (await bookA({ serviceId: cleaning, date: D, time: "21:00", ...sara })) as any;
  expect("One phone can hold at most 3 upcoming bookings: the 4th is refused", lim1.booked && lim2.booked && lim3.booked === false && lim3.reason === "too_many_bookings", [lim1.booked, lim2.booked, lim3.reason]);

  const wrongPhone = (await cancelBooking.run(ctxA, cancelBooking.input.parse({ code: b1.code, customerPhone: "0500000000" }))) as any;
  const wrongCode = (await cancelBooking.run(ctxA, cancelBooking.input.parse({ code: "BK-2222AA", customerPhone: "0551234567" }))) as any;
  const otherBiz = (await cancelBooking.run(ctxB, cancelBooking.input.parse({ code: b1.code, customerPhone: "0551234567" }))) as any;
  expect("Cancel with the wrong phone, a wrong code, or from another business → the SAME 'no booking matches' answer", !wrongPhone.cancelled && wrongPhone.message === wrongCode.message && wrongCode.message === otherBiz.message, { wrongPhone, wrongCode, otherBiz });
  const lower = cancelBooking.input.parse({ code: b1.code.toLowerCase(), customerPhone: "+966 55 123 4567" });
  const ok = (await cancelBooking.run(ctxA, lower)) as any;
  // Day 19: the chat only ASKS; the booking is cancelled when someone on the team approves.
  const waiting = await (await collections()).approvals.findOne({ businessId: idA, bookingId: b1Doc?._id, status: "pending" });
  const ownerId = (await (await collections()).users.findOne({ businessId: idA }))!._id;
  const decided = waiting ? await decide(waiting._id, "approve", { businessId: idA, userId: ownerId, name: "Owner" }) : null;
  const afterSlots = b1Doc ? await slots.countDocuments({ bookingId: b1Doc._id }) : -1;
  expect("Right code (any case) + same phone (any format) → a request waits; once approved it is cancelled and its 2 slots are free again", ok.approvalRequested === true && decided?.ok === true && decided.approval.status === "approved" && afterSlots === 0, { ok, decided, afterSlots });
  const twice = (await cancelBooking.run(ctxA, lower)) as any;
  const rebook = (await bookA({ serviceId: cleaning, date: D, time: "17:30", customerName: "Omar Ali", customerPhone: "0557654321" })) as any;
  expect("Cancelling twice → no; and 17:30 can now be booked by someone else", twice.cancelled === false && rebook.booked === true, { twice, rebook });

  // ── 3. Bookings API ─────────────────────────────────────────
  console.log("\n── Bookings API ──");
  const up = await reviewer.call("GET", "/api/bookings?scope=upcoming");
  const upCodes = (up.json?.bookings ?? []).map((b: { code: string }) => b.code);
  expect("Upcoming list (reviewer can read): 4 bookings, soonest first", up.status === 200 && upCodes.length === 4 && up.json.bookings.every((b: { start: string }, i: number, a: { start: string }[]) => !i || a[i - 1].start <= b.start), upCodes);
  const cancelledList = await ownerA.call("GET", "/api/bookings?scope=cancelled");
  expect("Cancelled list: the one the customer cancelled, marked 'customer'", cancelledList.json?.bookings?.length === 1 && cancelledList.json.bookings[0].cancelledBy === "customer", cancelledList.json);
  const bView = await ownerB.call("GET", "/api/bookings?scope=upcoming");
  expect("Another business sees none of them", bView.json?.bookings?.length === 0, bView.json);
  const target = up.json.bookings[0].id as string;
  const revCancel = await reviewer.call("POST", `/api/bookings/${target}/cancel`);
  const bCancel = await ownerB.call("POST", `/api/bookings/${target}/cancel`);
  const staffCancel = await ownerA.call("POST", `/api/bookings/${target}/cancel`);
  const staffAgain = await ownerA.call("POST", `/api/bookings/${target}/cancel`);
  expect("Staff cancel: reviewer 403, other business 404, owner 200 (cancelledBy staff), again 409", revCancel.status === 403 && bCancel.status === 404 && staffCancel.status === 200 && staffCancel.json?.booking?.cancelledBy === "staff" && staffAgain.status === 409, [revCancel.status, bCancel.status, staffCancel.status, staffAgain.status]);
  const noLeak = up.json.bookings[0];
  expect("A booking in the API has no internal fields (conversation, businessId)", !("conversationPublicId" in noLeak) && !("businessId" in noLeak), Object.keys(noLeak));

  // ── 4. The real agent, through the website widget ──────────
  console.log("\n── The agent books from chat messages (real AI) ──");
  // Start from a clean calendar for business A.
  await bookings.deleteMany({ businessId: idA });
  await slots.deleteMany({ businessId: idA });
  const when = `${WEEKDAY[localDateParts(saudiTime(D, 720)).day]} ${D}`;
  const chat = new Chat(keyA);
  const t1 = await chat.say(`Hi, I'd like to book a teeth cleaning on ${when} at 5 PM. Is that free?`);
  expect("1. 'Book a cleaning … at 5 PM, is that free?' → checkAvailability is used, nothing booked yet", !!t1.done?.tools.includes("checkAvailability") && (await bookings.countDocuments({ businessId: idA })) === 0, { tools: t1.done?.tools, text: t1.text });
  let booking = null as Awaited<ReturnType<typeof bookings.findOne>>;
  const replies = [
    "Great. My name is Sara Ahmed and my mobile is 0551234567. Yes, please book it.",
    "Yes, I confirm: teeth cleaning, 5 PM, Sara Ahmed, 0551234567. Please book it now.",
    "Yes.",
  ];
  let bookedTurn = null as Awaited<ReturnType<Chat["say"]>> | null;
  for (const r of replies) {
    const turn = await chat.say(r);
    booking = await bookings.findOne({ businessId: idA, status: "booked" });
    if (booking) {
      bookedTurn = turn;
      break;
    }
  }
  expect(
    `2. After name, mobile and a yes → a REAL booking: cleaning, ${D} 17:00, Sara Ahmed, +966551234567, from the website`,
    !!booking && booking.serviceName === "Teeth cleaning" && booking.date === D && booking.time === "17:00" && /sara/i.test(booking.customerName) && booking.customerPhone === "+966551234567" && booking.channel === "widget" && booking.conversationPublicId === chat.id,
    booking,
  );
  expect("   …and the reply gives the customer the booking code (createBooking used)", !!booking && !!bookedTurn?.text.includes(booking.code) && !!bookedTurn.done?.tools.includes("createBooking"), bookedTurn?.text);
  const conv = await (await collections()).conversations.findOne({ businessId: idA, publicId: chat.id });
  expect("   …and the Inbox shows the tools on the reply", !!conv?.messages.some((m) => m.tools?.includes("createBooking")), conv?.messages.map((m) => m.tools));

  if (booking) {
    const stranger = new Chat(keyA);
    const s1 = await stranger.say(`Please cancel booking ${booking.code}, my mobile is 0500000000.`);
    const still = await bookings.findOne({ _id: booking._id });
    expect("3. A stranger with the code but another mobile → NOT cancelled", still?.status === "booked" && !!s1.done?.tools.includes("cancelBooking"), { status: still?.status, text: s1.text });
    const c1 = await chat.say(`I can't come any more. Please cancel my booking ${booking.code}, mobile 0551234567.`);
    const gone = await bookings.findOne({ _id: booking._id });
    // Day 19: the chat sends a request; the booking stays until the team approves it.
    expect("4. The customer asks to cancel from the chat (code + mobile) → a request waits for approval, still booked", gone?.status === "booked" && !!c1.done?.approvalRequested && !!c1.done?.tools.includes("cancelBooking") && (await (await collections()).approvals.countDocuments({ bookingId: booking._id, status: "pending" })) === 1, { status: gone?.status, text: c1.text });
  }

  const night3 = new Chat(keyA);
  const n1 = await night3.say(`Book me a teeth cleaning on ${when} at 3 AM. Name Ali Hassan, mobile 0559876543. Yes, I confirm.`);
  const at3 = await bookings.findOne({ businessId: idA, customerPhone: "+966559876543", status: "booked" });
  expect("5. 'Book at 3 AM' (closed) → no booking is made, and the reply doesn't claim one", !at3 && !BOOKING_CODE_PATTERN.test(n1.text.match(/BK-\w{6}/)?.[0] ?? ""), { at3, text: n1.text });

  const ar = new Chat(keyA);
  const a1 = await ar.say(`أبغى أحجز موعد تنظيف أسنان يوم ${D} الساعة 6 المساء، هل هو متاح؟`);
  expect("6. Arabic: 'أبغى أحجز تنظيف أسنان…' → checks free times, replies in Arabic", !!a1.done?.tools.includes("checkAvailability") && isArabic(a1.text), { tools: a1.done?.tools, text: a1.text });

  // Business B: its only service is switched off → no booking tools at all.
  await ownerB.call("PUT", `/api/bookings/services/${bServiceId}`, { ...cleaningIn, name: "Coffee tasting", active: false });
  const cafe = new Chat(keyB);
  const k1 = await cafe.say(`Can I book a coffee tasting on ${when} at 5 PM?`);
  expect("7. A business with no bookable service: no booking tool is offered or used", !(k1.done?.tools ?? []).some((t) => ["checkAvailability", "createBooking"].includes(t)), { tools: k1.done?.tools, text: k1.text });
}

async function cleanup() {
  const ids = created.businessIds.filter(Boolean).map((id) => new ObjectId(id));
  const { businesses, users, sessions, faqs, chunks, conversations, agents, services, slots, bookings, actionLogs } = await collections();
  const q = { businessId: { $in: ids } };
  await Promise.all([conversations.deleteMany(q), faqs.deleteMany(q), chunks.deleteMany(q), agents.deleteMany(q), sessions.deleteMany(q), services.deleteMany(q), slots.deleteMany(q), actionLogs.deleteMany(q)]);
  await Promise.all([(await collections()).invoices.deleteMany(q), (await collections()).leads.deleteMany(q), (await collections()).approvals.deleteMany(q)]); // Day 17, 19
  const k = await bookings.deleteMany(q);
  const u = await users.deleteMany({ $or: [q, { email: { $in: created.emails } }] });
  const b = await businesses.deleteMany({ _id: { $in: ids } });
  console.log(`\nCleaned up: ${b.deletedCount} businesses, ${u.deletedCount} users, ${k.deletedCount} bookings.`);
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
