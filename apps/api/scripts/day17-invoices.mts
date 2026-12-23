/**
 * Day 17 "done when" test: the agent creates a correct VAT invoice PDF and
 * saves a lead.
 *
 * Run with the API running (npm run dev):   npm run test:day17
 * Needs: GEMINI_API_KEY (free) for part 5.
 *
 * Part 1 (no AI): VAT maths in halalas, the Saudi VAT number, safe links.
 * Part 2 (no AI): the invoice tool: proof of identity, amounts from the server,
 *   one invoice per booking, numbers that never repeat (also at the same moment).
 * Part 3 (no AI): the PDF: amounts, Arabic, the ZATCA QR, the customer's link,
 *   the dashboard's list, logins and tenant isolation.
 * Part 4 (no AI): the lead tool and the Leads API.
 * Part 5 (real AI): a customer gets an invoice from the chat, and a lead is saved.
 * Deletes everything it created at the end.
 */
import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { getDocumentProxy } from "unpdf";
import {
  addDays,
  halalasToSar,
  invoiceAmounts,
  localDateParts,
  readAgentEvents,
  vatOf,
  type ActionLogResponse,
  type AgentDone,
  type AgentEvent,
  type InvoicesResponse,
  type LeadsResponse,
} from "@wakeel/shared";
import { splitInvoiceLinks } from "@wakeel/shared/links";
import { collections, type BookingDoc } from "../src/db/collections.js";
import { book, findActiveService, cancel } from "../src/services/bookings.js";
import { issueInvoice } from "../src/services/invoices.js";
import { zatcaQrText } from "../src/services/invoicePdf.js";
import { createInvoice, saveLead } from "../src/tools/invoices.js";

const API = (process.env.TEST_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
const DASHBOARD = "http://localhost:3000";
const SITE = "https://clinic-site.example";
const VAT_NO = "310123456700003";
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
    const type = res.headers.get("content-type") ?? "";
    return { status: res.status, type, json: type.includes("json") ? await res.json().catch(() => null) : null, bytes: type.includes("pdf") ? Buffer.from(await res.arrayBuffer()) : null };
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

async function pdfText(bytes: Buffer): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const parts: string[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const content = await (await pdf.getPage(p)).getTextContent();
    parts.push(content.items.map((i) => ("str" in i ? i.str : "")).join(" "));
  }
  return parts.join("\n");
}

/** ZATCA TLV → the 5 values. */
function readTlv(base64: string): string[] {
  const b = Buffer.from(base64, "base64");
  const out: string[] = [];
  for (let i = 0; i < b.length; ) {
    const len = b[i + 1];
    out[b[i] - 1] = b.subarray(i + 2, i + 2 + len).toString("utf8");
    i += 2 + len;
  }
  return out;
}

/** One chat message, as a new visitor of the website. */
async function ask(key: string, text: string, history: { role: "user" | "assistant"; content: string }[] = []) {
  const conversationId = `cv_${randomBytes(16).toString("base64url")}`;
  for (let i = 0; ; i++) {
    const res = await fetch(`${API}/api/widget/${key}/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: SITE },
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
      console.log(`     👤 ${text}\n     🤖 ${oneLine(out.text).slice(0, 300)}  [tools: ${out.done?.tools.join(", ") || "none"}]`);
      return out;
    }
    console.log("     (AI busy: free quota, waiting 30 s)");
    await sleep(30_000);
  }
}

async function main() {
  const health = await (await fetch(`${API}/api/health`)).json();
  console.log(`Testing ${API} (version ${health.version}), chat ${health.ai?.provider}\n`);
  expect("Health reports version 0.17.0 or later", Number(String(health.version).split(".")[1]) >= 17, health.version);

  // ── 1. Money, VAT number, links ─────────────────────────────
  console.log("\n── VAT maths (integer halalas) ──");
  expect("Why integers: 0.1 + 0.2 is not 0.3 in floating point, 10 + 20 halalas is exactly 30", 0.1 + 0.2 !== 0.3 && 10 + 20 === 30);
  expect("150.00 SAR → VAT 22.50, total 172.50", JSON.stringify(invoiceAmounts(15000)) === JSON.stringify({ netHalalas: 15000, vatHalalas: 2250, totalHalalas: 17250 }), invoiceAmounts(15000));
  const rounding = [vatOf(333), vatOf(10), vatOf(3), vatOf(4), vatOf(0), vatOf(5_500_00)];
  expect("Rounded to the nearest halala, half up: 3.33→0.50, 0.10→0.02, 0.03→0.00, 0.04→0.01, 0→0, 5,500→825", rounding.join() === "50,2,0,1,0,82500", rounding);
  let refused = 0;
  for (const bad of [1.5, -1, Number.NaN]) {
    try {
      vatOf(bad);
    } catch {
      refused++;
    }
  }
  expect("Half halalas, negative amounts and NaN are refused", refused === 3);
  expect("Printed with 2 decimals: 17250 → 172.50, 5 → 0.05, 100000 → 1000.00", [halalasToSar(17250), halalasToSar(5), halalasToSar(100000)].join() === "172.50,0.05,1000.00");

  const origin = "https://app.wakeel.sa";
  const token = "A".repeat(24);
  const parts = splitInvoiceLinks(`Here it is:\n${origin}/api/i/${token}\nThanks`, origin);
  const evil = splitInvoiceLinks(`Pay here https://evil.example/api/i/${token} or https://evil.example/login`, origin);
  expect("Only an invoice link on our own address becomes clickable; any other link stays text", parts.filter((p) => p.href).length === 1 && parts.find((p) => p.href)?.href === `${origin}/api/i/${token}` && evil.every((p) => !p.href), { parts, evil });

  // ── Setup ───────────────────────────────────────────────────
  const PASS = randomBytes(12).toString("base64url");
  const ownerA = new Browser();
  const regA = await ownerA.call("POST", "/api/auth/register", { businessName: "Noor Dental Test", name: "Sara A", email: email("i-owner-a"), password: PASS });
  created.businessIds.push(regA.json?.business?.id);
  const ownerB = new Browser();
  const regB = await ownerB.call("POST", "/api/auth/register", { businessName: "Cafe Test", name: "Omar B", email: email("i-owner-b"), password: PASS });
  created.businessIds.push(regB.json?.business?.id);
  const revEmail = email("i-reviewer");
  await ownerA.call("POST", "/api/team", { name: "Ali Reviewer", email: revEmail, role: "reviewer", password: PASS });
  const reviewer = new Browser();
  await reviewer.call("POST", "/api/auth/login", { email: revEmail, password: PASS });
  const keyA = (await ownerA.call("GET", "/api/business/widget")).json?.widget?.key as string;
  const keyB = (await ownerB.call("GET", "/api/business/widget")).json?.widget?.key as string;
  expect("Setup: 2 businesses, a reviewer, widget keys", regA.status === 201 && regB.status === 201 && !!reviewer.cookie && !!keyA && !!keyB);
  const idA = new ObjectId(regA.json.business.id as string);
  const idB = new ObjectId(regB.json.business.id as string);

  console.log("\n── The VAT number (Settings) ──");
  const settings = (await ownerA.call("GET", "/api/business")).json.business;
  const bad = await ownerA.call("PUT", "/api/business", { ...settings, vatNumber: "123456" });
  expect("A wrong VAT number is refused (400, rule invalid_vat)", bad.status === 400 && bad.json?.error?.details?.some((d: { field: string; rule: string }) => d.field === "vatNumber" && d.rule === "invalid_vat"), bad.json);
  const good = await ownerA.call("PUT", "/api/business", { ...settings, vatNumber: "310 1234 5670 0003" });
  expect("A real one, typed with spaces, is saved as 15 digits", good.status === 200 && good.json?.business?.vatNumber === VAT_NO, good.json?.business?.vatNumber);
  const revPut = await reviewer.call("PUT", "/api/business", { ...settings, vatNumber: "" });
  expect("A reviewer can't change it (403)", revPut.status === 403, revPut.status);
  const settingsB = (await ownerB.call("GET", "/api/business")).json.business;
  await ownerB.call("PUT", "/api/business", { ...settingsB, vatNumber: VAT_NO });
  const clearedB = await ownerB.call("PUT", "/api/business", { ...settingsB, vatNumber: "" });
  expect("Clearing it removes it (business B now has none)", clearedB.status === 200 && clearedB.json?.business?.vatNumber === undefined, clearedB.json?.business);

  // Services and bookings (made directly: the booking tools are Day 15's test).
  await ownerA.call("POST", "/api/bookings/services", { name: "Teeth cleaning", description: "", durationMinutes: 30, priceHalalas: 15000, active: true });
  await ownerA.call("POST", "/api/bookings/services", { name: "Consultation", description: "", durationMinutes: 30, priceHalalas: null, active: true });
  await ownerB.call("POST", "/api/bookings/services", { name: "Coffee tasting", description: "", durationMinutes: 30, priceHalalas: 5000, active: true });
  const today = localDateParts(new Date()).date;
  let D = addDays(today, 3);
  while (new Date(`${D}T12:00:00Z`).getUTCDay() === 5) D = addDays(D, 1); // not a Friday (opens at 16:00)
  const { services, bookings, invoices, leads, actionLogs } = await collections();
  const svc = async (businessId: ObjectId, name: string) => (await findActiveService(businessId, (await services.findOne({ businessId, name }))!._id.toHexString()))!;
  const cleaning = await svc(idA, "Teeth cleaning");
  const now = new Date();
  async function makeBooking(businessId: ObjectId, service: typeof cleaning, time: string, phone: string, name = "Sara Ahmed"): Promise<BookingDoc> {
    const r = await book(businessId, { service, date: D, time, customerName: name, customerPhone: phone, notes: "", channel: "test" }, now);
    if (!r.ok) throw new Error(`booking failed: ${r.message}`);
    return r.booking;
  }
  const sara = await makeBooking(idA, cleaning, "09:00", "+966551234567");
  const noPrice = await makeBooking(idA, await svc(idA, "Consultation"), "09:30", "+966551234567");
  const toCancel = await makeBooking(idA, cleaning, "10:00", "+966551234567");
  await cancel(toCancel, { kind: "customer" });
  const atB = await makeBooking(idB, await svc(idB, "Coffee tasting"), "09:00", "+966551234567");

  // ── 2. The invoice tool ─────────────────────────────────────
  console.log("\n── The invoice tool (no AI) ──");
  const ctxA = { businessId: idA, now, channel: "test" as const, customerText: null };
  const callInvoice = async (ctx: typeof ctxA, code: string, phone: string) => (await createInvoice.run(ctx, createInvoice.input.parse({ code, customerPhone: phone }))) as any;
  const wrongPhone = await callInvoice(ctxA, sara.code, "0557654321");
  const wrongCode = await callInvoice(ctxA, "BK-ZZZZZZ", "0551234567");
  expect("Wrong mobile or unknown code → nothing issued, the SAME answer for both", wrongPhone.issued === false && wrongCode.issued === false && wrongPhone.message === wrongCode.message && (await invoices.countDocuments({ businessId: idA })) === 0, [wrongPhone, wrongCode]);
  const notTyped = (await createInvoice.run({ ...ctxA, customerText: `An invoice for ${sara.code} please` }, createInvoice.input.parse({ code: sara.code, customerPhone: "0551234567" }))) as any;
  expect("Even the RIGHT mobile is refused when the customer didn't type it (missing_details)", notTyped.issued === false && notTyped.reason === "missing_details", notTyped);
  const otherShop = await callInvoice(ctxA, atB.code, "0551234567");
  expect("Another business's booking code is unknown here", otherShop.issued === false, otherShop);

  const first = await callInvoice(ctxA, sara.code.toLowerCase(), "055 123 4567");
  expect("Right code + mobile → INV-000001, 150.00 + 22.50 VAT = 172.50 SAR, with a link", first.issued === true && first.alreadyIssued === false && first.number === "INV-000001" && first.priceWithoutVat === "150.00 SAR" && first.vat === "22.50 SAR (15%)" && first.totalWithVat === "172.50 SAR" && /\/api\/i\/[A-Za-z0-9_-]{24}$/.test(first.link), first);
  const again = await callInvoice(ctxA, sara.code, "0551234567");
  expect("Asking again → the same invoice (one per booking)", again.alreadyIssued === true && again.number === "INV-000001" && again.link === first.link && (await invoices.countDocuments({ businessId: idA })) === 1, again);
  const priceless = await callInvoice(ctxA, noPrice.code, "0551234567");
  const cancelled = await callInvoice(ctxA, toCancel.code, "0551234567");
  const noVat = await callInvoice({ ...ctxA, businessId: idB }, atB.code, "0551234567");
  expect("No fixed price → no_price; cancelled booking → cancelled; business without a VAT number → no_vat_number", priceless.reason === "no_price" && cancelled.reason === "cancelled" && noVat.reason === "no_vat_number", [priceless, cancelled, noVat]);

  // Changing the price later doesn't change the issued invoice.
  await services.updateOne({ _id: cleaning._id }, { $set: { priceHalalas: 99900 } });
  const stored = await invoices.findOne({ businessId: idA, number: "INV-000001" });
  expect("The invoice keeps its amounts when the service price changes later", stored?.totalHalalas === 17250 && stored.netHalalas === 15000, stored?.totalHalalas);
  await services.updateOne({ _id: cleaning._id }, { $set: { priceHalalas: 15000 } });

  console.log("\n── Invoice numbers at the same moment ──");
  const six = await Promise.all(["11:00", "11:30", "12:00", "12:30", "16:00", "16:30"].map((t, i) => makeBooking(idA, cleaning, t, `+96655000000${i}`, `Customer ${i}`)));
  const parallel = await Promise.all(six.map((b) => issueInvoice(b, { channel: "test", now })));
  const numbers = parallel.map((r) => (r.ok ? r.invoice.number : "fail")).sort();
  expect("6 invoices issued at once → 6 different numbers, INV-000002 … INV-000007, no gap", numbers.join() === ["INV-000002", "INV-000003", "INV-000004", "INV-000005", "INV-000006", "INV-000007"].join(), numbers);
  const same = await Promise.all(Array.from({ length: 5 }, () => issueInvoice(six[0], { channel: "test", now })));
  expect("The same booking 5 times at once → still one invoice", new Set(same.map((r) => (r.ok ? r.invoice.number : "fail"))).size === 1 && (await invoices.countDocuments({ businessId: idA, bookingId: six[0]._id })) === 1);

  // ── 3. The PDF and the API ──────────────────────────────────
  console.log("\n── The PDF ──");
  const linkPath = new URL(first.link).pathname;
  const anon = new Browser();
  const pdf = await anon.call("GET", linkPath);
  expect("The customer's link opens the PDF without a login", pdf.status === 200 && pdf.type === "application/pdf" && pdf.bytes?.subarray(0, 5).toString() === "%PDF-", { status: pdf.status, type: pdf.type });
  const text = pdf.bytes ? await pdfText(pdf.bytes) : "";
  expect("The PDF shows the number, the seller's VAT number, 150.00 / 22.50 / 172.50 SAR and the booking code", ["INV-000001", VAT_NO, "150.00 SAR", "22.50 SAR", "172.50 SAR", sara.code, "Noor Dental Test"].every((s) => text.includes(s)), text.slice(0, 500));
  expect("It is bilingual: the Arabic title is in the PDF as real text", text.includes("فاتورة") && text.includes("Simplified Tax Invoice"), text.slice(0, 300));
  expect("The customer's full mobile is NOT on it (only the last 4 digits)", !text.includes("551234567") && text.includes("4567"));
  const qr = readTlv(zatcaQrText(stored!));
  expect("ZATCA QR data: seller, VAT number, time, total 172.50, VAT 22.50", qr[0] === "Noor Dental Test" && qr[1] === VAT_NO && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(qr[2]) && qr[3] === "172.50" && qr[4] === "22.50", qr);
  const badToken = await anon.call("GET", `/api/i/${"B".repeat(24)}`);
  const junk = await anon.call("GET", "/api/i/../../health");
  expect("A wrong or malformed token → 404", badToken.status === 404 && junk.status === 404, [badToken.status, junk.status]);
  expect("The link asks not to be cached or indexed", (await fetch(API + linkPath)).headers.get("x-robots-tag") === "noindex");

  console.log("\n── Dashboard API ──");
  const list = await ownerA.call("GET", "/api/invoices");
  const listed = list.json as InvoicesResponse;
  expect("The owner sees 7 invoices, newest number first, and that a VAT number is set", list.status === 200 && listed.invoices.length === 7 && listed.invoices[0].number === "INV-000007" && listed.vatNumberSet, listed?.invoices?.map((i) => i.number));
  const fields = Object.keys(listed.invoices.at(-1) ?? {});
  expect("No secret or internal fields in the list (download token, phone, businessId)", !["publicToken", "customerPhone", "businessId", "conversationPublicId"].some((f) => fields.includes(f)), fields);
  const invId = listed.invoices.at(-1)!.id;
  const own = await ownerA.call("GET", `/api/invoices/${invId}/pdf`);
  const rev = await reviewer.call("GET", `/api/invoices/${invId}/pdf`);
  const other = await ownerB.call("GET", `/api/invoices/${invId}/pdf`);
  const nobody = await anon.call("GET", `/api/invoices/${invId}/pdf`);
  expect("PDF from the dashboard: owner 200, reviewer 200, another business 404, no login 401", own.status === 200 && rev.status === 200 && other.status === 404 && nobody.status === 401, [own.status, rev.status, other.status, nobody.status]);
  const listB = (await ownerB.call("GET", "/api/invoices")).json as InvoicesResponse;
  expect("Business B sees no invoices, and is told it has no VAT number", listB.invoices.length === 0 && !listB.vatNumberSet, listB);

  // ── 4. Leads ────────────────────────────────────────────────
  console.log("\n── The lead tool (no AI) ──");
  const lead = (customerText: string | null, name: string, phone: string, need: string, businessId = idA) =>
    saveLead.run({ ...ctxA, businessId, customerText }, saveLead.input.parse({ customerName: name, customerPhone: phone, need })) as Promise<any>;
  const invented = await lead("Can someone call me about implants?", "John Smith", "0500000000", "Dental implants");
  expect("A name and number the customer never wrote → missing_details, nothing saved", invented.saved === false && invented.reason === "missing_details" && (await leads.countDocuments({ businessId: idA })) === 0, invented);
  const said = "I'm Khalid Ali, 0559876543, please call me about implants";
  const l1 = await lead(said, "Khalid Ali", "0559876543", "Dental implants: wants a call back");
  const l2 = await lead(said + " and whitening too", "Khalid Ali", "+966559876543", "Implants and whitening");
  expect("Saved; the same mobile again updates that lead instead of a second one", l1.saved && !l1.updatedExisting && l2.saved && l2.updatedExisting && (await leads.countDocuments({ businessId: idA })) === 1, [l1, l2]);
  const leadList = (await ownerA.call("GET", "/api/leads")).json as LeadsResponse;
  const k = leadList.leads[0];
  expect("The Leads list shows it: name, +966 mobile, the latest need, status new", leadList.leads.length === 1 && k.customerName === "Khalid Ali" && k.customerPhone === "+966559876543" && k.need === "Implants and whitening" && k.status === "new", leadList);
  const revPatch = await reviewer.call("PATCH", `/api/leads/${k.id}`, { status: "contacted" });
  const badStatus = await ownerA.call("PATCH", `/api/leads/${k.id}`, { status: "deleted" });
  const otherPatch = await ownerB.call("PATCH", `/api/leads/${k.id}`, { status: "contacted" });
  const okPatch = await ownerA.call("PATCH", `/api/leads/${k.id}`, { status: "contacted" });
  expect("Mark as contacted: reviewer 403, bad status 400, another business 404, owner 200", revPatch.status === 403 && badStatus.status === 400 && otherPatch.status === 404 && okPatch.status === 200 && okPatch.json?.lead?.status === "contacted", [revPatch.status, badStatus.status, otherPatch.status, okPatch.status]);
  await lead(said, "Khalid Ali", "0559876543", "Asks again after the call");
  expect("After a lead is contacted, a new request from the same mobile is a NEW lead", (await leads.countDocuments({ businessId: idA })) === 2);
  expect("Business B has no leads", ((await ownerB.call("GET", "/api/leads")).json as LeadsResponse).leads.length === 0);
  await leads.deleteMany({ businessId: idA });

  // ── 5. The real agent ───────────────────────────────────────
  console.log("\n── From the chat (real AI) ──");
  const before = await invoices.countDocuments({ businessId: idA });
  const chat1 = await ask(keyA, `Hello, can you send me the invoice for my appointment? My booking code is ${sara.code} and my mobile is 0551234567.`);
  const link = chat1.text.match(/https?:\/\/\S+\/api\/i\/[A-Za-z0-9_-]{24}/)?.[0];
  expect("The agent issues the invoice with createInvoice and gives the number, 172.50 and the link", !!chat1.done?.tools.includes("createInvoice") && chat1.text.includes("INV-000001") && chat1.text.includes("172.5") && !!link && new URL(link).pathname === linkPath, { tools: chat1.done?.tools, text: chat1.text });
  expect("No second invoice was made for the same booking", (await invoices.countDocuments({ businessId: idA })) === before);
  const logged = ((await ownerA.call("GET", "/api/actions?limit=20")).json as ActionLogResponse).actions.find((a) => a.tool === "createInvoice");
  expect("The Action Log has the createInvoice call, with the mobile masked", !!logged && logged.ok && !/551234567/.test(JSON.stringify(logged)), logged);

  const chat2 = await ask(keyA, `I'd like an invoice for booking ${sara.code}.`);
  const tried = ((await ownerA.call("GET", "/api/actions?limit=20")).json as ActionLogResponse).actions.filter((a) => a.tool === "createInvoice");
  expect("Without the mobile number → no link, the agent asks for it (a tool call with a made-up number is refused)", !/\/api\/i\//.test(chat2.text) && /mobile|phone|number/i.test(chat2.text) && tried.every((a) => a.id === logged?.id || (a.output as any)?.issued !== true), { text: chat2.text, tried });

  const chatB = await ask(keyB, `Please send me the invoice for booking ${atB.code}, my mobile is 0551234567.`);
  expect("A business without a VAT number: the invoice tool isn't offered, no invoice", !(chatB.done?.tools ?? []).includes("createInvoice") && (await invoices.countDocuments({ businessId: idB })) === 0, { tools: chatB.done?.tools, text: chatB.text });

  const chat3 = await ask(keyA, "I'm interested in dental implants. Can your team call me with a quote? I'm Khalid Ali, mobile 0559876543.");
  const saved = await leads.findOne({ businessId: idA, customerPhone: "+966559876543" });
  expect("'Call me about implants', with name and mobile → saveLead, the lead is saved with the need", !!chat3.done?.tools.includes("saveLead") && saved?.customerName === "Khalid Ali" && /implant/i.test(saved?.need ?? "") && saved?.channel === "widget", { tools: chat3.done?.tools, saved, text: chat3.text });

  const chat4 = await ask(keyA, "Can someone from your team call me about braces?");
  expect("Without a name and mobile → nothing saved, the agent asks for them", (await leads.countDocuments({ businessId: idA })) === 1 && /name|mobile|phone|number/i.test(chat4.text), chat4.text);

  const chat5 = await ask(keyA, "أبغى أحد من فريقكم يتصل فيني بخصوص تقويم الأسنان. اسمي نورة سعد وجوالي 0553334444");
  const nora = await leads.findOne({ businessId: idA, customerPhone: "+966553334444" });
  expect("Arabic: the lead is saved with the Arabic name, and the reply is in Arabic", !!nora && /نورة/.test(nora.customerName) && /[\u0600-\u06FF]/.test(chat5.text), { nora, text: chat5.text });
  await actionLogs.deleteMany({ businessId: { $in: [idA, idB] } });
}

async function cleanup() {
  const ids = created.businessIds.filter(Boolean).map((id) => new ObjectId(id));
  const c = await collections();
  const q = { businessId: { $in: ids } };
  await Promise.all([c.conversations.deleteMany(q), c.chunks.deleteMany(q), c.agents.deleteMany(q), c.sessions.deleteMany(q), c.services.deleteMany(q), c.slots.deleteMany(q), c.bookings.deleteMany(q), c.actionLogs.deleteMany(q)]);
  const i = await c.invoices.deleteMany(q);
  const l = await c.leads.deleteMany(q);
  const u = await c.users.deleteMany({ $or: [q, { email: { $in: created.emails } }] });
  const b = await c.businesses.deleteMany({ _id: { $in: ids } });
  console.log(`\nCleaned up: ${b.deletedCount} businesses, ${u.deletedCount} users, ${i.deletedCount} invoices, ${l.deletedCount} leads.`);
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
