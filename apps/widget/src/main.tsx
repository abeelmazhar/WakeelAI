/**
 * Entry point: runs as soon as wakeel-widget.js loads on a business's site.
 *
 * 1. Reads its settings from its own <script> tag (data-api, data-title).
 * 2. Creates a <div> at the end of the page and attaches a SHADOW ROOT to it.
 *    Shadow DOM = a sealed box: the business's CSS can't break our widget, and
 *    our CSS can't break their site. Essential for anything embedded on
 *    websites we don't control.
 * 3. Renders the React <Widget> inside that box.
 */
import { createRoot } from "react-dom/client";
import { Widget } from "./Widget";
import { styles } from "./styles";

const script = document.currentScript as HTMLScriptElement | null
  // In dev (type="module") currentScript is null, so find our tag by its data-api attribute.
  ?? document.querySelector<HTMLScriptElement>("script[data-api]");

const apiUrl = (script?.dataset.api ?? "http://localhost:4000").replace(/\/$/, "");
const title = script?.dataset.title ?? "Wakeel AI";

const host = document.createElement("div");
host.id = "wakeel-widget";
document.body.appendChild(host);

const shadow = host.attachShadow({ mode: "open" });
const style = document.createElement("style");
style.textContent = styles;
shadow.appendChild(style);

const mount = document.createElement("div");
shadow.appendChild(mount);
createRoot(mount).render(<Widget apiUrl={apiUrl} title={title} />);
