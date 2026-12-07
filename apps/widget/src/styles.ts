// Plain CSS injected into the widget's shadow root (see main.tsx).
// Colours match the dashboard theme: emerald (brand) + desert gold (accent).
export const styles = `
:host { all: initial; }
* { box-sizing: border-box; font-family: system-ui, "Segoe UI", Tahoma, sans-serif; }
.bubble, .panel { position: fixed; bottom: 22px; right: 22px; z-index: 2147483000; }
.bubble { width: 60px; height: 60px; border-radius: 50%; border: none; cursor: pointer; display: grid; place-items: center;
  background: linear-gradient(135deg, #12b28c, #05735f); color: #fff;
  box-shadow: 0 12px 28px -8px rgba(5,115,95,.6), 0 0 0 4px rgba(18,178,140,.15); transition: transform .2s; }
.bubble:hover { transform: translateY(-2px) scale(1.04); }
.bubble .dot { position: absolute; top: 6px; right: 6px; width: 12px; height: 12px; border-radius: 50%; background: #f0c977; border: 2px solid #fff; }
.panel { width: 360px; height: 520px; max-height: calc(100vh - 44px); display: flex; flex-direction: column; background: #f6f5f0;
  border-radius: 20px; overflow: hidden; box-shadow: 0 24px 60px -12px rgba(4,33,29,.35), 0 0 0 1px rgba(4,33,29,.06);
  animation: pop .22s ease-out; }
@keyframes pop { from { opacity: 0; transform: translateY(12px) scale(.98); } to { opacity: 1; transform: none; } }
header { display: flex; align-items: center; gap: 10px; padding: 14px 16px; color: #fff;
  background: radial-gradient(120% 140% at 0% 0%, #12b28c 0%, #05735f 55%, #04211d 100%); }
header .avatar { width: 36px; height: 36px; border-radius: 12px; background: rgba(255,255,255,.14); display: grid; place-items: center; position: relative; }
header .avatar::after { content: ""; position: absolute; right: -2px; bottom: -2px; width: 10px; height: 10px; border-radius: 50%; background: #34d3a6; border: 2px solid #05735f; }
header .who { flex: 1; line-height: 1.25; }
header .who b { display: block; font-size: 15px; }
header .who span { font-size: 12px; color: rgba(255,255,255,.75); }
header .close { background: rgba(255,255,255,.12); border: none; color: #fff; width: 30px; height: 30px; border-radius: 10px; cursor: pointer; font-size: 14px; }
header .close:hover { background: rgba(255,255,255,.22); }
.messages { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 10px; }
.msg { margin: 0; padding: 10px 14px; border-radius: 16px; max-width: 85%; font-size: 14px; line-height: 1.55; white-space: pre-wrap; unicode-bidi: plaintext; }
.msg.user { align-self: flex-end; background: linear-gradient(135deg, #069073, #05735f); color: #fff; border-bottom-right-radius: 6px; }
.msg.assistant { align-self: flex-start; background: #fff; color: #0f1f1c; border: 1px solid #e6e2d6; border-bottom-left-radius: 6px; }
.typing { display: inline-flex; gap: 4px; align-items: center; }
.typing i { width: 6px; height: 6px; border-radius: 50%; background: #12b28c; animation: blink 1s infinite; }
.typing i:nth-child(2) { animation-delay: .15s; } .typing i:nth-child(3) { animation-delay: .3s; }
@keyframes blink { 0%, 100% { opacity: .25; } 50% { opacity: 1; } }
.welcome { margin: auto 0; text-align: center; color: #65716d; font-size: 13px; }
.welcome b { display: block; color: #0f1f1c; font-size: 16px; margin-bottom: 4px; }
.welcome .ar { font-size: 15px; color: #05735f; margin-top: 6px; }
.error { color: #b91c1c; font-size: 13px; margin: 0; background: #fef2f2; border: 1px solid #fecaca; padding: 8px 10px; border-radius: 10px; }
form { display: flex; gap: 8px; padding: 12px; background: #fff; border-top: 1px solid #e6e2d6; }
input { flex: 1; padding: 11px 14px; border: 1px solid #e6e2d6; border-radius: 14px; font-size: 14px; background: #f6f5f0; outline: none; color: #0f1f1c; }
input:focus { border-color: #12b28c; box-shadow: 0 0 0 4px rgba(18,178,140,.15); background: #fff; }
form button { width: 44px; border: none; border-radius: 14px; background: #069073; color: #fff; cursor: pointer; display: grid; place-items: center; }
form button:hover { background: #05735f; }
form button:disabled { opacity: .45; cursor: default; }
.brand { text-align: center; font-size: 11px; color: #8a938f; padding: 0 0 8px; background: #fff; }
.brand b { color: #05735f; }
`;
