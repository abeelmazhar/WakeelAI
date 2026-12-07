/**
 * Day 4 "done when" test: two businesses can't see each other's data.
 *
 * Run with the API running (npm run dev):   npm run test:day4
 *
 * It acts like real browsers: each "browser" below keeps its own cookie, just
 * like two people logged in on two laptops. At the end it deletes everything
 * it created, so your database stays clean.
 */
import { ObjectId } from "mongodb";
import { collections } from "../src/db/collections.js";

const API = (process.env.TEST_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
const ORIGIN = "http://localhost:3000";
const run = Date.now().toString(36);
const created = { businessIds: [] as string[], emails: [] as string[] };

/** A tiny browser: remembers the session cookie between requests. */
class Browser {
  cookie = "";
  constructor(readonly label: string) {}
  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(API + path, {
      method,
      headers: {
        "content-type": "application/json",
        origin: ORIGIN,
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) {
      const pair = setCookie.split(";")[0]; // "wakeel_sid=abc..."
      this.cookie = pair.endsWith("=") ? "" : pair; // cleared cookie → forget it
    }
    const text = await res.text();
    return { status: res.status, json: text ? JSON.parse(text) : null, setCookie };
  }
}

let passed = 0;
let failed = 0;
function expect(name: string, ok: boolean, info?: unknown) {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok || info === undefined ? "" : `\n     got: ${JSON.stringify(info)}`}`);
}

const email = (who: string) => {
  const e = `${who}.${run}@wakeel.test`;
  created.emails.push(e);
  return e;
};

async function main() {
  console.log(`Testing ${API}\n`);
  const PASS = "correct-horse-1";

  // ── 1. Two businesses sign up ──────────────────────────────
  const ownerA = new Browser("A owner");
  const regA = await ownerA.call("POST", "/api/auth/register", { businessName: "Al Noor Dental", name: "Sara A", email: email("owner-a"), password: PASS });
  expect("A: register → 201", regA.status === 201, regA);
  expect("A: cookie is HttpOnly + SameSite=Lax", /HttpOnly/i.test(regA.setCookie ?? "") && /SameSite=Lax/i.test(regA.setCookie ?? ""), regA.setCookie);
  expect("A: response has no password hash", !JSON.stringify(regA.json).includes("passwordHash"));
  created.businessIds.push(regA.json?.business?.id);

  const ownerB = new Browser("B owner");
  const regB = await ownerB.call("POST", "/api/auth/register", { businessName: "Riyadh Auto Parts", name: "Omar B", email: email("owner-b"), password: PASS });
  expect("B: register → 201", regB.status === 201, regB);
  created.businessIds.push(regB.json?.business?.id);

  // ── 2. Who am I? ───────────────────────────────────────────
  const meA = await ownerA.call("GET", "/api/auth/me");
  expect("A: /me shows business A, role owner", meA.json?.business?.name === "Al Noor Dental" && meA.json?.user?.role === "owner", meA.json);

  // ── 3. A builds a team ─────────────────────────────────────
  const mgr = await ownerA.call("POST", "/api/team", { name: "Huda Manager", email: email("mgr-a"), role: "manager", password: PASS });
  expect("A owner adds a manager → 201", mgr.status === 201, mgr);
  const rev = await ownerA.call("POST", "/api/team", { name: "Ali Reviewer", email: email("rev-a"), role: "reviewer", password: PASS });
  expect("A owner adds a reviewer → 201", rev.status === 201, rev);

  // ── 4. ISOLATION ───────────────────────────────────────────
  const teamA = await ownerA.call("GET", "/api/team");
  expect("A sees exactly 3 members", teamA.json?.members?.length === 3, teamA.json);
  const teamB = await ownerB.call("GET", "/api/team");
  expect("B sees only 1 member (itself)", teamB.json?.members?.length === 1, teamB.json);
  expect("B's list has none of A's people", !JSON.stringify(teamB.json).includes("owner-a") && !JSON.stringify(teamB.json).includes("mgr-a"));

  const peek = await ownerB.call("GET", `/api/team/${mgr.json?.member?.id}`);
  expect("B asks for A's manager by ID → 404 (not even 403)", peek.status === 404, peek);

  const sneaky = await ownerB.call("POST", "/api/team", { name: "Sneaky Person", email: email("sneaky"), role: "manager", password: PASS, businessId: regA.json?.business?.id });
  expect("B tries to add a member into A (businessId in body) → created in B, not A", sneaky.status === 201);
  const teamA2 = await ownerA.call("GET", "/api/team");
  expect("…and A's team is still 3", teamA2.json?.members?.length === 3, teamA2.json);

  // ── 5. Roles ───────────────────────────────────────────────
  const reviewer = new Browser("A reviewer");
  const revLogin = await reviewer.call("POST", "/api/auth/login", { email: `rev-a.${run}@wakeel.test`, password: PASS });
  expect("Reviewer logs in → 200", revLogin.status === 200, revLogin);
  const revList = await reviewer.call("GET", "/api/team");
  expect("Reviewer can VIEW the team", revList.status === 200 && revList.json?.members?.length === 3);
  const revAdd = await reviewer.call("POST", "/api/team", { name: "Nope Person", email: email("nope"), role: "owner", password: PASS });
  expect("Reviewer tries to add a member → 403 forbidden", revAdd.status === 403, revAdd);

  const manager = new Browser("A manager");
  await manager.call("POST", "/api/auth/login", { email: `mgr-a.${run}@wakeel.test`, password: PASS });
  const mgrAdd = await manager.call("POST", "/api/team", { name: "Nope Person", email: email("nope2"), role: "owner", password: PASS });
  expect("Manager tries to add a member → 403 forbidden", mgrAdd.status === 403, mgrAdd);

  // ── 6. Login rules ─────────────────────────────────────────
  const stranger = new Browser("stranger");
  const wrongPw = await stranger.call("POST", "/api/auth/login", { email: `owner-a.${run}@wakeel.test`, password: "wrong-password" });
  const noUser = await stranger.call("POST", "/api/auth/login", { email: `nobody.${run}@wakeel.test`, password: "wrong-password" });
  expect("Wrong password → 401", wrongPw.status === 401, wrongPw);
  expect("Unknown email gives the SAME message as wrong password", noUser.status === 401 && noUser.json?.error?.message === wrongPw.json?.error?.message, noUser);
  const dup = await stranger.call("POST", "/api/auth/register", { businessName: "Copycat", name: "Copy Cat", email: `owner-a.${run}@wakeel.test`, password: PASS });
  expect("Register with an existing email → 409", dup.status === 409, dup);
  const noCookie = await stranger.call("GET", "/api/team");
  expect("No cookie → 401", noCookie.status === 401, noCookie);

  // ── 7. CSRF: a request from another website ────────────────
  const csrf = await ownerA.call("POST", "/api/team", { name: "Evil Person", email: email("evil"), role: "owner", password: PASS }, { origin: "https://evil.example" });
  expect("POST from another website (with A's cookie!) → 403 bad_origin", csrf.status === 403 && csrf.json?.error?.code === "bad_origin", csrf);

  // ── 8. Logout really ends the session ──────────────────────
  const stolenCookie = ownerA.cookie; // pretend someone copied it
  const out = await ownerA.call("POST", "/api/auth/logout");
  expect("Logout → 204", out.status === 204, out);
  const thief = new Browser("thief");
  thief.cookie = stolenCookie;
  const replay = await thief.call("GET", "/api/auth/me");
  expect("Old (copied) cookie after logout → 401", replay.status === 401, replay);
}

async function cleanup() {
  const { businesses, users, sessions } = await collections();
  const ids = created.businessIds.filter(Boolean).map((id) => new ObjectId(id));
  await sessions.deleteMany({ businessId: { $in: ids } });
  const u = await users.deleteMany({ $or: [{ businessId: { $in: ids } }, { email: { $in: created.emails } }] });
  const b = await businesses.deleteMany({ _id: { $in: ids } });
  console.log(`\nCleaned up: ${b.deletedCount} businesses, ${u.deletedCount} users.`);
}

try {
  await main();
} catch (err) {
  failed++;
  console.error("\n❌ Test crashed:", (err as Error).message);
} finally {
  await cleanup().catch((e) => console.error("cleanup failed:", e.message));
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
