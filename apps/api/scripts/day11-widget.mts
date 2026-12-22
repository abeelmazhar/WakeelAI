/**
 * Day 11 "done when" test: the website widget's public API works from ANY
 * website (CORS), streams answers, and keeps every business separate.
 *
 * Run with the API running (npm run dev):   npm run test:day11
 * Needs: GEMINI_API_KEY (free) for the chat part.
 *
 * Covers: the key is made once and is stable; the public config (branding);
 * CORS headers and the preflight for a stranger website; "allowed websites"
 * (403 for others, the dashboard always allowed); bad/unknown keys → 404;
 * a streamed answer with sources through the widget; business B's key never
 * sees A's knowledge; settings validation; reviewers can't change settings;
 * only the owner can make a new key, and the old key then stops working.
 * Deletes everything it created at the end.
 */
import { ObjectId } from "mongodb";
import { readAgentEvents, type AgentEvent, type WidgetSettings } from "@wakeel/shared";
import { collections } from "../src/db/collections.js";

const API = (process.env.TEST_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
const DASHBOARD = "http://localhost:3000";
const SITE = "https://clinic-site.example"; // a business's own website
const STRANGER = "https://evil.example";
const run = Date.now().toString(36);
const created = { businessIds: [] as string[], emails: [] as string[] };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Browser {
  cookie = "";
  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(API + path, {
      method,
      headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), origin: DASHBOARD, ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) this.cookie = setCookie.split(";")[0];
    const json = await res.json().catch(() => null);
    return { status: res.status, json, headers: res.headers };
  }
}

/** A visitor on someone's website: no cookie, an Origin header like a real browser. */
async function widgetGet(key: string, origin = SITE) {
  const res = await fetch(`${API}/api/widget/${key}`, { headers: { origin } });
  return { status: res.status, json: await res.json().catch(() => null), headers: res.headers };
}

async function widgetAsk(key: string, question: string, origin = SITE) {
  for (let i = 0; ; i++) {
    const res = await fetch(`${API}/api/widget/${key}/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify({ messages: [{ role: "user", content: question }] }),
    });
    const out = { status: res.status, cors: res.headers.get("access-control-allow-origin"), events: [] as string[], text: "", sources: [] as { sourceName: string }[], json: null as any };
    if (!res.headers.get("content-type")?.startsWith("text/event-stream")) out.json = await res.json().catch(() => null);
    else
      await readAgentEvents(res.body!, (e: AgentEvent) => {
        out.events.push(e.event);
        if (e.event === "sources") out.sources = e.data.sources;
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

  // ── 1. Setup: two businesses, a reviewer, one FAQ each ─────
  const PASS = "correct-horse-1";
  const ownerA = new Browser();
  const regA = await ownerA.call("POST", "/api/auth/register", { businessName: "Widget Dental", name: "Sara A", email: email("w-owner-a"), password: PASS });
  created.businessIds.push(regA.json?.business?.id);
  const ownerB = new Browser();
  const regB = await ownerB.call("POST", "/api/auth/register", { businessName: "Widget Auto Parts", name: "Omar B", email: email("w-owner-b"), password: PASS });
  created.businessIds.push(regB.json?.business?.id);
  const revEmail = email("w-rev-a");
  await ownerA.call("POST", "/api/team", { name: "Ali Reviewer", email: revEmail, role: "reviewer", password: PASS });
  const reviewer = new Browser();
  await reviewer.call("POST", "/api/auth/login", { email: revEmail, password: PASS });
  const faqA = await ownerA.call("POST", "/api/knowledge/faqs", { question: "How much is a dental implant?", answer: "A dental implant with crown costs 5,500 SAR per tooth." });
  await ownerB.call("POST", "/api/knowledge/faqs", { question: "How much are brake pads for a Camry?", answer: "Front brake pads for a Toyota Camry cost 280 SAR." });
  expect("Setup: 2 businesses, a reviewer and FAQs", regA.status === 201 && regB.status === 201 && faqA.status === 201);

  // ── 2. The key ─────────────────────────────────────────────
  const w1 = await ownerA.call("GET", "/api/business/widget");
  const w2 = await ownerA.call("GET", "/api/business/widget");
  const A = w1.json?.widget as WidgetSettings;
  expect("First visit makes a widget key (wk_…) with default settings", w1.status === 200 && /^wk_[A-Za-z0-9_-]{16,}$/.test(A?.key) && A.color === "#069073" && A.allowedOrigins.length === 0, w1.json);
  expect("The key stays the same on the next visit", w2.json?.widget?.key === A.key);
  const B = (await ownerB.call("GET", "/api/business/widget")).json?.widget as WidgetSettings;
  expect("Each business gets its own key", !!B?.key && B.key !== A.key);
  const revView = await reviewer.call("GET", "/api/business/widget");
  expect("A reviewer can SEE the widget settings", revView.status === 200 && revView.json?.widget?.key === A.key);

  // ── 3. Public config + CORS ────────────────────────────────
  const cfg = await widgetGet(A.key);
  expect("Public config: name, colour, greeting, available (no login)", cfg.status === 200 && cfg.json?.name === "Widget Dental" && cfg.json?.color === "#069073" && "greeting" in cfg.json && typeof cfg.json?.available === "boolean", cfg.json);
  expect("Public config has no private fields (no key, no allowed websites, no ids)", !JSON.stringify(cfg.json).includes(A.key) && !("allowedOrigins" in cfg.json) && !("id" in cfg.json));
  expect("CORS: any website may read it (Access-Control-Allow-Origin: *)", cfg.headers.get("access-control-allow-origin") === "*");
  expect("Cached for a minute by browsers", /max-age=60/.test(cfg.headers.get("cache-control") ?? ""), cfg.headers.get("cache-control"));
  const pre = await fetch(`${API}/api/widget/${A.key}/chat`, { method: "OPTIONS", headers: { origin: STRANGER, "access-control-request-method": "POST", "access-control-request-headers": "content-type" } });
  expect("Preflight (OPTIONS) from a stranger website is answered 204 with POST + content-type allowed", pre.status === 204 && /POST/.test(pre.headers.get("access-control-allow-methods") ?? "") && /content-type/i.test(pre.headers.get("access-control-allow-headers") ?? ""), [pre.status, [...pre.headers]]);
  const dashPre = await fetch(`${API}/api/agent/chat`, { method: "OPTIONS", headers: { origin: STRANGER, "access-control-request-method": "POST" } });
  expect("…but the dashboard's private API does NOT allow stranger websites", dashPre.headers.get("access-control-allow-origin") !== STRANGER && dashPre.headers.get("access-control-allow-origin") !== "*" || !process.env.CORS_ORIGIN, dashPre.headers.get("access-control-allow-origin"));

  // ── 4. Bad keys ────────────────────────────────────────────
  expect("A malformed key → 404", (await widgetGet("not-a-key")).status === 404);
  expect("An unknown (well-formed) key → 404", (await widgetGet("wk_AAAAAAAAAAAAAAAAAAAAAA")).status === 404);

  // ── 5. Chat through the widget ─────────────────────────────
  // Atlas's vector index picks up a new chunk a moment after it's saved: wait until search finds it.
  for (let i = 0; i < 20; i++) {
    if ((await ownerA.call("POST", "/api/knowledge/search", { query: "dental implant price" })).json?.results?.length) break;
    await sleep(1500);
  }
  const askA = await widgetAsk(A.key, "How much is a dental implant?");
  expect("Widget chat streams: sources → delta… → done", askA.status === 200 && askA.events[0] === "sources" && askA.events.includes("delta") && askA.events.at(-1) === "done", askA);
  expect("…with the right answer and a source", /5[,٬]?500/.test(askA.text) && askA.sources.length > 0, { text: askA.text, sources: askA.sources });
  expect("…and the CORS header on the stream", askA.cors === "*", askA.cors);
  const askB = await widgetAsk(B.key, "How much is a dental implant?");
  expect("Business B's widget never answers with A's knowledge", askB.status === 200 && !/5[,٬]?500/.test(askB.text) && askB.sources.every((s) => !/implant/i.test(s.sourceName)), { text: askB.text, sources: askB.sources });
  const bad = await fetch(`${API}/api/widget/${A.key}/chat`, { method: "POST", headers: { "content-type": "application/json", origin: SITE }, body: JSON.stringify({ messages: [] }) });
  expect("Empty messages → 400 validation_error", bad.status === 400 && (await bad.json())?.error?.code === "validation_error");

  // ── 6. Settings ────────────────────────────────────────────
  const invalid = await ownerA.call("PUT", "/api/business/widget", { color: "green", greeting: { en: "", ar: "" }, allowedOrigins: ["https://ok.example", "not a url/with path"] });
  const fields = (invalid.json?.error?.details ?? []).map((f: any) => `${f.field}:${f.rule}`);
  expect("Bad colour and bad website → 400 with field errors", invalid.status === 400 && fields.some((f: string) => f.startsWith("color")) && fields.includes("allowedOrigins.1:invalid_origin"), invalid.json);
  const save = await ownerA.call("PUT", "/api/business/widget", { color: "#7A3FC2", greeting: { en: "Welcome!", ar: "أهلاً!" }, allowedOrigins: ["clinic-site.example", SITE] });
  expect("Save: colour lower-cased, 'clinic-site.example' → https origin, duplicates removed", save.status === 200 && save.json?.widget?.color === "#7a3fc2" && JSON.stringify(save.json?.widget?.allowedOrigins) === JSON.stringify([SITE]), save.json);
  expect("A reviewer can't change settings (403)", (await reviewer.call("PUT", "/api/business/widget", { color: "#000000", greeting: { en: "", ar: "" }, allowedOrigins: [] })).status === 403);
  const cfg2 = await widgetGet(A.key);
  expect("The public config shows the new branding", cfg2.json?.color === "#7a3fc2" && cfg2.json?.greeting?.ar === "أهلاً!", cfg2.json);

  // ── 7. Allowed websites ────────────────────────────────────
  expect("Allowed website → 200", (await widgetGet(A.key, SITE)).status === 200);
  const blocked = await widgetGet(A.key, STRANGER);
  expect("Other website → 403 origin_not_allowed", blocked.status === 403 && blocked.json?.error?.code === "origin_not_allowed", blocked.json);
  const blockedChat = await widgetAsk(A.key, "How much is a dental implant?", STRANGER);
  expect("…and it can't chat either (403, no AI call)", blockedChat.status === 403 && blockedChat.events.length === 0, blockedChat);
  expect("The dashboard (test page) is always allowed", (await widgetGet(A.key, DASHBOARD)).status === 200);

  // ── 8. New key ─────────────────────────────────────────────
  expect("A reviewer can't make a new key (403)", (await reviewer.call("POST", "/api/business/widget/new-key")).status === 403);
  const nk = await ownerA.call("POST", "/api/business/widget/new-key");
  const newKey = nk.json?.widget?.key;
  expect("The owner makes a new key; settings are kept", nk.status === 200 && !!newKey && newKey !== A.key && nk.json?.widget?.color === "#7a3fc2", nk.json);
  expect("The old key stops working (404)", (await widgetGet(A.key)).status === 404);
  expect("The new key works", (await widgetGet(newKey)).status === 200);
}

async function cleanup() {
  const ids = created.businessIds.filter(Boolean).map((id) => new ObjectId(id));
  const { businesses, users, sessions, faqs, chunks } = await collections();
  await faqs.deleteMany({ businessId: { $in: ids } });
  const ch = await chunks.deleteMany({ businessId: { $in: ids } });
  await sessions.deleteMany({ businessId: { $in: ids } });
  const u = await users.deleteMany({ $or: [{ businessId: { $in: ids } }, { email: { $in: created.emails } }] });
  await (await collections()).actionLogs.deleteMany({ businessId: { $in: ids } }); // Day 16: the agent's tool calls are logged
  await Promise.all([(await collections()).invoices.deleteMany({ businessId: { $in: ids } }), (await collections()).leads.deleteMany({ businessId: { $in: ids } })]); // Day 17
  const b = await businesses.deleteMany({ _id: { $in: ids } });
  console.log(`\nCleaned up: ${b.deletedCount} businesses, ${u.deletedCount} users, ${ch.deletedCount} chunks.`);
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
