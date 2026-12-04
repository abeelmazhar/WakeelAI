// Plain CSS injected into the widget's shadow root (see main.tsx).
export const styles = `
:host { all: initial; }
* { box-sizing: border-box; font-family: system-ui, "Segoe UI", Tahoma, sans-serif; }
.bubble, .panel { position: fixed; bottom: 20px; right: 20px; z-index: 2147483000; }
.bubble { width: 56px; height: 56px; border-radius: 50%; border: none; background: #0f766e; color: #fff; font-size: 24px; cursor: pointer; }
.panel { width: 340px; height: 460px; display: flex; flex-direction: column; background: #fff; border: 1px solid #e5e7eb; border-radius: 14px; overflow: hidden; }
header { display: flex; justify-content: space-between; align-items: center; padding: 12px 14px; background: #0f766e; color: #fff; font-weight: 600; font-size: 15px; }
header button { background: none; border: none; color: #fff; font-size: 16px; cursor: pointer; }
.messages { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
.msg { margin: 0; padding: 8px 12px; border-radius: 12px; max-width: 85%; font-size: 14px; line-height: 1.5; white-space: pre-wrap; unicode-bidi: plaintext; }
.msg.user { align-self: flex-end; background: #0f766e; color: #fff; }
.msg.assistant { align-self: flex-start; background: #f1f5f9; color: #111; }
.hint { color: #6b7280; font-size: 13px; text-align: center; margin: auto 0; }
.error { color: #b91c1c; font-size: 13px; margin: 0; }
form { display: flex; gap: 8px; padding: 10px; border-top: 1px solid #e5e7eb; }
input { flex: 1; padding: 9px 10px; border: 1px solid #d1d5db; border-radius: 8px; font-size: 14px; }
form button { padding: 0 14px; border: none; border-radius: 8px; background: #0f766e; color: #fff; cursor: pointer; }
form button:disabled { opacity: 0.5; cursor: default; }
`;
