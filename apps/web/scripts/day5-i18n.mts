/**
 * Day 5 checks: Arabic/English + RTL.   Run: npm run test:day5
 *
 * Part 1 (no server needed): every English key has an Arabic text, none empty.
 * Part 2 (needs `npm run dev` running): language URLs, redirects, the
 * wakeel_lang cookie, <html lang dir>, the protected dashboard, and API
 * field errors carrying a translatable `rule`.
 */
import { ar } from "../src/i18n/locales/ar";
import { en } from "../src/i18n/locales/en";
import { createI18n } from "../src/i18n/i18n";

const WEB = (process.env.WEB_URL ?? "http://localhost:3000").replace(/\/$/, "");
let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, info = "") {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "✅" : "❌"} ${name}${info ? `  (${info})` : ""}`);
}

// ── Part 1: translations ─────────────────────────────────────
type Tree = { [k: string]: string | Tree };
function leaves(tree: Tree, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out.set(key, v);
    else for (const [kk, vv] of leaves(v, key)) out.set(kk, vv);
  }
  return out;
}
// Plural forms differ per language (en: one/other, ar: zero/one/two/few/many/other): compare the base key.
const base = (k: string) => k.replace(/_(zero|one|two|few|many|other)$/, "");
const enKeys = leaves(en as unknown as Tree);
const arKeys = leaves(ar as unknown as Tree);
const arBases = new Set([...arKeys.keys()].map(base));
const missing = [...enKeys.keys()].filter((k) => !arBases.has(base(k)));
check("Every English key has an Arabic translation", missing.length === 0, missing.join(", "));
const empty = [...arKeys].filter(([, v]) => !v.trim()).map(([k]) => k);
check("No empty Arabic texts", empty.length === 0, empty.join(", "));

const tAr = createI18n("ar").t;
const plural = [0, 1, 2, 5, 11, 100].map((count) => tAr("team.count", { count }));
check("Arabic plurals pick 6 different forms", new Set(plural).size === 6, plural.join(" | "));
check("English plural", String(createI18n("en").t("team.count", { count: 1 })) === "1 member");

// ── Part 2: the running app ──────────────────────────────────
async function get(path: string, headers: Record<string, string> = {}) {
  return fetch(WEB + path, { redirect: "manual", headers });
}

try {
  await fetch(WEB, { redirect: "manual" });
} catch {
  console.log(`\n⚠️  ${WEB} isn't running: start it with "npm run dev" for part 2.`);
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

let r = await get("/login", { "accept-language": "ar-SA,ar;q=0.9,en;q=0.8" });
check("Arabic browser: /login → /ar/login", r.status === 307 && r.headers.get("location")?.endsWith("/ar/login") === true, String(r.headers.get("location")));

r = await get("/login", { "accept-language": "en-US,en;q=0.9" });
check("English browser: /login → /en/login", r.headers.get("location")?.endsWith("/en/login") === true);

r = await get("/", { cookie: "wakeel_lang=ar", "accept-language": "en" });
check("Cookie wins over the browser language", r.headers.get("location")?.endsWith("/ar") === true);

r = await get("/ar/login");
check("Opening /ar/... remembers it (Set-Cookie wakeel_lang=ar)", (r.headers.get("set-cookie") ?? "").includes("wakeel_lang=ar"));

const arHtml = await (await get("/ar/login")).text();
check('/ar pages: <html lang="ar" dir="rtl">', /<html[^>]*lang="ar"[^>]*dir="rtl"/.test(arHtml));
check("/ar pages: Arabic text in the HTML from the server", arHtml.includes("أهلًا بعودتك"));
const enHtml = await (await get("/en/login")).text();
check('/en pages: <html lang="en" dir="ltr">', /<html[^>]*lang="en"[^>]*dir="ltr"/.test(enHtml));

r = await get("/ar/dashboard");
check("Dashboard without login → /ar/login (same language)", r.headers.get("location")?.endsWith("/ar/login") === true);

r = await get("/fr/login");
check("Unknown language → gets a real language prefix", r.status === 307 && r.headers.get("location")?.includes("/en/fr/login") === true);

const res = await fetch(`${WEB}/api/auth/register`, {
  method: "POST",
  headers: { "content-type": "application/json", origin: WEB },
  body: JSON.stringify({ businessName: "X", name: "S", email: "nope", password: "123" }),
});
const body = (await res.json()) as { error?: { details?: { field: string; rule: string; params?: { minimum?: number } }[] } };
const rules = Object.fromEntries((body.error?.details ?? []).map((d) => [d.field, d.rule]));
check("API field errors carry a translatable rule", rules.email === "invalid_email" && rules.password === "too_small", JSON.stringify(rules));
const pw = body.error?.details?.find((d) => d.field === "password");
check("…and its numbers (minimum 8)", pw?.params?.minimum === 8);
check("Translated: " + tAr("validation.too_small", { minimum: 8 }), tAr("validation.too_small", { minimum: 8 }).includes("8"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
