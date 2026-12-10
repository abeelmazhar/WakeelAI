/**
 * Entry point: runs as soon as widget.js loads on a business's website.
 *
 *   <script src="https://<dashboard>/widget.js" data-key="wk_…" defer></script>
 *
 * 1. Reads its settings from its own <script> tag:
 *      data-key   the business's widget key (required)
 *      data-api   where the API is (optional: by default the server that served widget.js)
 *      data-lang  "ar" or "en" (optional: else the page's <html lang>, else the business's language)
 * 2. Loads the business's branding. If that fails (wrong key, website not
 *    allowed) it only logs a warning: a broken widget must never break the
 *    business's own website.
 * 3. Creates a <div> with a SHADOW ROOT and renders the React <Widget> in it.
 *    Shadow DOM = a sealed box: the website's CSS can't break the widget, and
 *    the widget's CSS can't break the website.
 */
import { createRoot } from "react-dom/client";
import { createClient } from "./api";
import { styles } from "./styles";
import type { Lang } from "./texts";
import { Widget } from "./Widget";

const script =
  (document.currentScript as HTMLScriptElement | null) ??
  // In dev (type="module") currentScript is null, so find our tag by its data-key attribute.
  document.querySelector<HTMLScriptElement>("script[data-key]");

const key = script?.dataset.key ?? "";
const apiUrl = (script?.dataset.api ?? (script?.src ? new URL(script.src).origin : location.origin)).replace(/\/$/, "");

function pickLanguage(fallback: Lang): Lang {
  const wanted = script?.dataset.lang ?? document.documentElement.lang;
  if (wanted?.toLowerCase().startsWith("ar")) return "ar";
  if (wanted?.toLowerCase().startsWith("en")) return "en";
  return fallback;
}

async function start() {
  if (!key) return console.warn("[Wakeel] Add data-key=\"wk_…\" to the widget's <script> tag.");
  const client = createClient(apiUrl, key);
  let config;
  try {
    config = await client.loadConfig();
  } catch (err) {
    return console.warn("[Wakeel] The chat widget could not start:", err instanceof Error ? err.message : err);
  }

  const host = document.createElement("div");
  host.id = "wakeel-widget";
  document.body.appendChild(host);
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = styles;
  shadow.appendChild(style);
  const mount = document.createElement("div");
  shadow.appendChild(mount);

  createRoot(mount).render(<Widget client={client} config={config} storageKey={`wakeel:${key}`} initialLang={pickLanguage(config.defaultLanguage)} />);
}

void start();
