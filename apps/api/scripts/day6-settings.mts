/**
 * Day 6 "done when" test: settings save to MongoDB and reload correctly.
 *
 * Run with the API running (npm run dev):   npm run test:day6
 *
 * Covers: defaults for a new business, a full save + reload, phone
 * normalisation, nested validation errors (each with its path and rule),
 * roles (reviewer can read, not write), tenant isolation, logo upload rules,
 * and the shared hours logic (Ramadan, overnight shifts, Eid closures).
 * Deletes everything it created at the end (including the Cloudinary logo).
 */
import { ObjectId } from "mongodb";
import { hoursOn, isOpenAt, suggestSpecialPeriods, type BusinessProfile } from "@wakeel/shared";
import { collections } from "../src/db/collections.js";
import { deleteImage, isStorageConfigured } from "../src/services/cloudinary.js";

const API = (process.env.TEST_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
const ORIGIN = "http://localhost:3000";
const run = Date.now().toString(36);
const created = { businessIds: [] as string[], emails: [] as string[] };

class Browser {
  cookie = "";
  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const isRaw = body instanceof Uint8Array;
    const res = await fetch(API + path, {
      method,
      headers: { "content-type": isRaw ? "image/png" : "application/json", origin: ORIGIN, ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
      body: body === undefined ? undefined : isRaw ? body : JSON.stringify(body),
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) this.cookie = setCookie.split(";")[0];
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    return { status: res.status, json };
  }
}

let passed = 0;
let failed = 0;
function expect(name: string, ok: boolean, info?: unknown) {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok || info === undefined ? "" : `\n     got: ${JSON.stringify(info).slice(0, 400)}`}`);
}
const email = (who: string) => {
  const e = `${who}.${run}@wakeel.test`;
  created.emails.push(e);
  return e;
};
/** The editable part of a profile (what the page sends). */
const settingsOf = (b: BusinessProfile) => ({
  name: b.name,
  type: b.type,
  city: b.city,
  defaultLanguage: b.defaultLanguage,
  weeklyHours: b.weeklyHours,
  specialPeriods: b.specialPeriods,
  ...(b.phone && { phone: b.phone }),
});
/** A tiny valid 1×1 PNG. */
const PNG = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));

async function main() {
  console.log(`Testing ${API}\n`);
  const PASS = "correct-horse-1";

  const ownerA = new Browser();
  const regA = await ownerA.call("POST", "/api/auth/register", { businessName: "Al Noor Dental", name: "Sara A", email: email("owner-a"), password: PASS });
  created.businessIds.push(regA.json?.business?.id);
  const ownerB = new Browser();
  const regB = await ownerB.call("POST", "/api/auth/register", { businessName: "Riyadh Auto Parts", name: "Omar B", email: email("owner-b"), password: PASS });
  created.businessIds.push(regB.json?.business?.id);
  const reviewerEmail = email("rev-a");
  await ownerA.call("POST", "/api/team", { name: "Ali Reviewer", email: reviewerEmail, role: "reviewer", password: PASS });
  const reviewer = new Browser();
  await reviewer.call("POST", "/api/auth/login", { email: reviewerEmail, password: PASS });

  // ── 1. A new business gets complete defaults ───────────────
  const first = await ownerA.call("GET", "/api/business");
  const d: BusinessProfile = first.json?.business;
  expect("GET /api/business → 200 with defaults", first.status === 200 && d?.city === "riyadh" && d?.defaultLanguage === "ar" && d?.timezone === "Asia/Riyadh", first.json);
  expect("Default hours: split shifts Sun, Friday evening only", d?.weeklyHours.sun.shifts.length === 2 && d?.weeklyHours.fri.shifts[0].from === "16:00");

  // ── 2. Save everything, then reload ────────────────────────
  const ramadan = { id: "r1", kind: "ramadan", startDate: "2027-02-08", endDate: "2027-03-08", closed: false, shifts: [{ from: "10:00", to: "16:00" }, { from: "21:00", to: "02:00" }] };
  const eid = { id: "e1", kind: "eid_al_fitr", startDate: "2027-03-09", endDate: "2027-03-11", closed: true, shifts: [] };
  const full = {
    ...settingsOf(d),
    name: "Al Noor Dental Clinic",
    type: "dental",
    city: "jeddah",
    phone: "055 123 4567",
    defaultLanguage: "en",
    weeklyHours: { ...d.weeklyHours, fri: { open: false, shifts: [] } },
    specialPeriods: [ramadan, eid],
    businessId: new ObjectId().toHexString(), // ← an attacker's extra field: must be ignored
    _id: "nope",
  };
  const save = await ownerA.call("PUT", "/api/business", full);
  expect("Owner saves settings → 200", save.status === 200, save.json);
  expect("Phone normalised to +966…", save.json?.business?.phone === "+966551234567", save.json?.business?.phone);
  expect("Injected businessId/_id ignored (same business id)", save.json?.business?.id === regA.json?.business?.id);

  const reload = await ownerA.call("GET", "/api/business");
  const r: BusinessProfile = reload.json?.business;
  expect(
    "Reload returns exactly what was saved",
    r?.name === "Al Noor Dental Clinic" && r.type === "dental" && r.city === "jeddah" && r.defaultLanguage === "en" && r.weeklyHours.fri.open === false && r.specialPeriods.length === 2 && r.specialPeriods[0].shifts[1].to === "02:00",
    r,
  );
  expect("updatedAt is set", !!r?.updatedAt);
  const me = await ownerA.call("GET", "/api/auth/me");
  expect("/me shows the new business name", me.json?.business?.name === "Al Noor Dental Clinic");

  // Clearing an optional field removes it
  const cleared = await ownerA.call("PUT", "/api/business", { ...settingsOf(r), phone: "" });
  expect("Empty phone removes it", cleared.status === 200 && cleared.json?.business?.phone === undefined, cleared.json?.business?.phone);

  // ── 3. Nested validation: each error has a path and a rule ──
  const bad = await ownerA.call("PUT", "/api/business", {
    ...settingsOf(r),
    phone: "12345",
    city: "other", // …without cityOther
    weeklyHours: {
      ...r.weeklyHours,
      sun: { open: true, shifts: [{ from: "21:00", to: "02:00" }, { from: "09:00", to: "13:00" }] }, // overnight not last + out of order
      mon: { open: true, shifts: [] }, // open with no shift
      tue: { open: true, shifts: [{ from: "25:00", to: "13:00" }] }, // not a time
    },
    specialPeriods: [
      { id: "x1", kind: "custom", startDate: "2027-04-10", endDate: "2027-04-01", closed: true, shifts: [] }, // no label, end < start
      { ...ramadan, id: "x2" },
      { ...eid, id: "x3", startDate: "2027-03-08" }, // overlaps Ramadan's last day
    ],
  });
  const rules = Object.fromEntries(((bad.json?.error?.details ?? []) as { field: string; rule: string }[]).map((x) => [x.field, x.rule]));
  expect("Invalid settings → 400 validation_error", bad.status === 400 && bad.json?.error?.code === "validation_error");
  expect("phone → invalid_phone", rules.phone === "invalid_phone", rules);
  expect("cityOther → required", rules.cityOther === "required", rules);
  expect("sun shift 0 → overnight_last", rules["weeklyHours.sun.shifts.0.to"] === "overnight_last", rules);
  expect("sun shift 1 → overlap (out of order)", rules["weeklyHours.sun.shifts.1.from"] === "overlap", rules);
  expect("mon open without shifts → required_shift", rules["weeklyHours.mon.shifts"] === "required_shift", rules);
  expect("tue 25:00 → invalid_time", rules["weeklyHours.tue.shifts.0.from"] === "invalid_time", rules);
  expect("custom period without name → required", rules["specialPeriods.0.label"] === "required", rules);
  expect("end before start → date_order", rules["specialPeriods.0.endDate"] === "date_order", rules);
  expect("overlapping periods → period_overlap", rules["specialPeriods.2.startDate"] === "period_overlap", rules);
  const after = await ownerA.call("GET", "/api/business");
  expect("A rejected save changes nothing", after.json?.business?.city === "jeddah");

  // ── 4. Roles ───────────────────────────────────────────────
  const revGet = await reviewer.call("GET", "/api/business");
  expect("Reviewer can read settings", revGet.status === 200 && revGet.json?.business?.name === "Al Noor Dental Clinic");
  const revPut = await reviewer.call("PUT", "/api/business", settingsOf(r));
  expect("Reviewer cannot save → 403", revPut.status === 403, revPut.json);
  const revLogo = await reviewer.call("PUT", "/api/business/logo", PNG);
  expect("Reviewer cannot upload a logo → 403", revLogo.status === 403);

  // ── 5. Tenant isolation ────────────────────────────────────
  const bGet = await ownerB.call("GET", "/api/business");
  expect("B sees ITS OWN settings (defaults), not A's", bGet.json?.business?.name === "Riyadh Auto Parts" && bGet.json?.business?.specialPeriods.length === 0);
  await ownerB.call("PUT", "/api/business", { ...settingsOf(bGet.json.business), city: "dammam" });
  const aAgain = await ownerA.call("GET", "/api/business");
  expect("B saving doesn't touch A", aAgain.json?.business?.city === "jeddah" && (await ownerB.call("GET", "/api/business")).json?.business?.city === "dammam");
  const csrf = await ownerA.call("PUT", "/api/business", settingsOf(r), { origin: "https://evil.example" });
  expect("Save from another website → 403 bad_origin", csrf.status === 403 && csrf.json?.error?.code === "bad_origin");
  const anon = await new Browser().call("GET", "/api/business");
  expect("Not logged in → 401", anon.status === 401);

  // ── 6. Logo ────────────────────────────────────────────────
  const notImage = await ownerA.call("PUT", "/api/business/logo", new TextEncoder().encode("<svg onload=alert(1)>"));
  expect("A text/SVG file pretending to be an image → 415", notImage.status === 415 && notImage.json?.error?.code === "unsupported_image", notImage.json);
  const tooBig = await ownerA.call("PUT", "/api/business/logo", new Uint8Array(2 * 1024 * 1024 + 10));
  expect("A file over 2 MB → 413", tooBig.status === 413, tooBig.status);
  if (isStorageConfigured()) {
    const up = await ownerA.call("PUT", "/api/business/logo", PNG);
    expect("Real PNG → 200 with a Cloudinary URL", up.status === 200 && /^https:\/\/res\.cloudinary\.com\//.test(up.json?.business?.logoUrl ?? ""), up.json);
    const meLogo = await ownerA.call("GET", "/api/auth/me");
    expect("/me includes the logo URL", meLogo.json?.business?.logoUrl === up.json?.business?.logoUrl);
    const del = await ownerA.call("DELETE", "/api/business/logo");
    expect("Delete logo → logoUrl null", del.status === 200 && del.json?.business?.logoUrl === null);
  } else {
    console.log("⚠️  Cloudinary not configured: logo upload checks skipped");
  }

  // ── 7. The shared hours logic (what the AI agent will use) ─
  const s = { weeklyHours: r.weeklyHours, specialPeriods: r.specialPeriods };
  expect("Normal Sunday → weekly hours", hoursOn(s, "2027-01-03").shifts.length === 2 && !hoursOn(s, "2027-01-03").period);
  expect("Friday (closed in weekly hours)", hoursOn(s, "2027-01-08").open === false);
  expect("A date in Ramadan → Ramadan hours", hoursOn(s, "2027-02-15").period?.kind === "ramadan" && hoursOn(s, "2027-02-15").shifts[1].from === "21:00");
  expect("Eid al-Fitr → closed", hoursOn(s, "2027-03-10").open === false && hoursOn(s, "2027-03-10").period?.kind === "eid_al_fitr");
  // 1:00 AM Riyadh time on 16 Feb = 22:00 UTC on 15 Feb. Open thanks to the 21:00 → 02:00 shift that started on the 15th.
  expect("Ramadan 01:00 (after Iftar shift) → open", isOpenAt(s, new Date("2027-02-15T22:00:00Z")) === true);
  expect("Ramadan 03:00 → closed", isOpenAt(s, new Date("2027-02-16T00:00:00Z")) === false);
  expect("Ramadan 18:00 (before Iftar) → closed", isOpenAt(s, new Date("2027-02-16T15:00:00Z")) === false);
  const sug = suggestSpecialPeriods("2026-12-07");
  const ram = sug.find((p) => p.kind === "ramadan");
  expect("Umm al-Qura: Ramadan 1448 starts 8 Feb 2027", ram?.startDate === "2027-02-08", ram);
  expect("Suggestions never overlap each other", sug.every((p, i) => i === 0 || p.startDate > sug[i - 1].endDate), sug);
}

async function cleanup() {
  const ids = created.businessIds.filter(Boolean).map((id) => new ObjectId(id));
  const { businesses, users, sessions } = await collections();
  for (const b of await businesses.find({ _id: { $in: ids }, logo: { $exists: true } }).toArray()) await deleteImage(b.logo!.publicId).catch(() => {});
  await sessions.deleteMany({ businessId: { $in: ids } });
  const u = await users.deleteMany({ $or: [{ businessId: { $in: ids } }, { email: { $in: created.emails } }] });
  const b = await businesses.deleteMany({ _id: { $in: ids } });
  console.log(`\nCleaned up: ${b.deletedCount} businesses, ${u.deletedCount} users.`);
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
