// Plain CSS injected into the widget's shadow root (see main.tsx).
// --wk = the business's colour (Widget page in the dashboard). Darker and lighter
// shades are mixed from it with color-mix(), so ONE colour brands the whole widget.
export const styles = `
:host { all: initial; }
* { box-sizing: border-box; font-family: system-ui, "Segoe UI", Tahoma, "IBM Plex Sans Arabic", sans-serif; }
.wk { --wk-dark: color-mix(in srgb, var(--wk) 70%, #000); --wk-soft: color-mix(in srgb, var(--wk) 14%, #fff); }

/* Position: bottom-right, or bottom-LEFT in Arabic (right-to-left). */
.bubble, .panel { position: fixed; bottom: 22px; right: 22px; z-index: 2147483000; }
.rtl .bubble, .rtl .panel { right: auto; left: 22px; }

.bubble { width: 60px; height: 60px; border-radius: 50%; border: none; cursor: pointer; display: grid; place-items: center;
  background: linear-gradient(135deg, var(--wk), var(--wk-dark)); color: #fff;
  box-shadow: 0 12px 28px -8px color-mix(in srgb, var(--wk) 60%, transparent), 0 0 0 4px color-mix(in srgb, var(--wk) 15%, transparent); transition: transform .2s; }
.bubble:hover { transform: translateY(-2px) scale(1.04); }
.bubble .dot { position: absolute; top: 6px; right: 6px; width: 12px; height: 12px; border-radius: 50%; background: #f0c977; border: 2px solid #fff; }

.panel { width: 370px; height: 560px; max-height: calc(100vh - 44px); display: flex; flex-direction: column; background: #f6f5f0;
  border-radius: 20px; overflow: hidden; box-shadow: 0 24px 60px -12px rgba(4,33,29,.35), 0 0 0 1px rgba(4,33,29,.06);
  animation: pop .22s ease-out; }
@keyframes pop { from { opacity: 0; transform: translateY(12px) scale(.98); } to { opacity: 1; transform: none; } }
@media (max-width: 480px) { .panel { inset: 0; width: auto; height: auto; max-height: none; border-radius: 0; } }

header { display: flex; align-items: center; gap: 10px; padding: 14px 16px; color: #fff;
  background: radial-gradient(120% 140% at 0% 0%, var(--wk) 0%, var(--wk-dark) 70%, #04211d 120%); }
header .avatar { width: 38px; height: 38px; flex-shrink: 0; border-radius: 12px; background: rgba(255,255,255,.16); display: grid; place-items: center; overflow: hidden; }
header .avatar .initial { font-size: 17px; }
header .avatar img { width: 100%; height: 100%; object-fit: contain; background: #fff; padding: 3px; }
header .who { flex: 1; min-width: 0; line-height: 1.25; }
header .who b { display: block; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
header .who span { font-size: 12px; color: rgba(255,255,255,.78); }
header button { background: rgba(255,255,255,.14); border: none; color: #fff; height: 30px; border-radius: 10px; cursor: pointer; font-size: 12px; }
header button:hover { background: rgba(255,255,255,.26); }
header .lang { padding: 0 10px; font-weight: 600; }
header .close { width: 30px; font-size: 14px; }

.messages { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 10px; }
.msg { margin: 0; padding: 10px 14px; border-radius: 16px; max-width: 85%; font-size: 14px; line-height: 1.6; }
.msg p { margin: 0; white-space: pre-wrap; unicode-bidi: plaintext; }
.msg.user { align-self: flex-end; background: linear-gradient(135deg, var(--wk), var(--wk-dark)); color: #fff; border-end-end-radius: 6px; }
.msg.assistant { align-self: flex-start; background: #fff; color: #0f1f1c; border: 1px solid #e6e2d6; border-end-start-radius: 6px; }
.msg.staff { border-color: var(--wk); background: var(--wk-soft); }
.msg .author { display: block; font-size: 11px; font-weight: 700; color: var(--wk-dark); margin-bottom: 2px; }
.team { margin: 0; padding: 6px 12px; font-size: 12px; text-align: center; background: var(--wk-soft); color: var(--wk-dark); }
.msg a.file { display: inline-block; margin: 4px 0; padding: 6px 12px; border-radius: 10px; background: var(--wk-soft); color: var(--wk-dark); font-weight: 600; text-decoration: none; }
.msg a.file:hover { text-decoration: underline; }
sup { font-size: 10px; font-weight: 700; color: var(--wk-dark); background: var(--wk-soft); border-radius: 6px; padding: 0 4px; margin-inline: 2px; }
.sources { list-style: none; margin: 8px 0 0; padding: 8px 0 0; border-top: 1px dashed #e6e2d6; display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 11.5px; color: #65716d; }
.sources .label { font-weight: 600; }

.typing { display: inline-flex; gap: 4px; align-items: center; }
.typing i { width: 6px; height: 6px; border-radius: 50%; background: var(--wk); animation: blink 1s infinite; }
.typing i:nth-child(2) { animation-delay: .15s; } .typing i:nth-child(3) { animation-delay: .3s; }
@keyframes blink { 0%, 100% { opacity: .25; } 50% { opacity: 1; } }

.welcome { margin: auto 0; text-align: center; color: #65716d; font-size: 13px; line-height: 1.6; }
.welcome b { display: block; color: #0f1f1c; font-size: 16px; margin-bottom: 4px; }
.error { color: #b91c1c; font-size: 13px; margin: 0; background: #fef2f2; border: 1px solid #fecaca; padding: 8px 10px; border-radius: 10px; }

form { display: flex; gap: 8px; padding: 12px; background: #fff; border-top: 1px solid #e6e2d6; }
input { flex: 1; min-width: 0; padding: 11px 14px; border: 1px solid #e6e2d6; border-radius: 14px; font-size: 14px; background: #f6f5f0; outline: none; color: #0f1f1c; }
input:focus { border-color: var(--wk); box-shadow: 0 0 0 4px color-mix(in srgb, var(--wk) 15%, transparent); background: #fff; }
form button { width: 44px; flex-shrink: 0; border: none; border-radius: 14px; background: var(--wk); color: #fff; cursor: pointer; display: grid; place-items: center; }
form button:disabled { opacity: .45; cursor: default; }
.rtl form button svg { transform: scaleX(-1); }
.brand { text-align: center; font-size: 11px; color: #8a948f; padding: 6px 0 8px; background: #fff; }
.brand b { color: var(--wk-dark); }
`;
