/**
 * Day 3 skeleton of the chat widget: a bubble that opens a small chat panel
 * and talks to POST /api/chat. Day 11 adds streaming, branding and RTL polish.
 *
 * Logic:
 *  - `messages` (React state) holds the whole conversation on the page.
 *  - On send: add the user's message, POST the full list to the API (the AI
 *    has no memory: it needs the earlier messages each time to keep context),
 *    then add the reply. Errors are shown in the chat instead of crashing.
 *  - The text box gets dir="auto": the browser picks right-to-left for
 *    Arabic and left-to-right for English by itself.
 */
import { useState, type FormEvent } from "react";
import type { ApiErrorBody, ChatMessage, ChatResponse } from "@wakeel/shared";

export function Widget({ apiUrl, title }: { apiUrl: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;

    const next: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setBusy(true);
    setError(null);

    try {
      const res = await fetch(`${apiUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-20) }), // only recent history: fewer tokens
      });
      const data = (await res.json()) as ChatResponse | ApiErrorBody;
      if (!res.ok || "error" in data) {
        throw new Error("error" in data ? data.error.message : `HTTP ${res.status}`);
      }
      setMessages([...next, { role: "assistant", content: data.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach the server");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button className="bubble" onClick={() => setOpen(true)} aria-label="Open chat">
        💬
      </button>
    );
  }

  return (
    <div className="panel" role="dialog" aria-label={`${title} chat`}>
      <header>
        <span>{title}</span>
        <button onClick={() => setOpen(false)} aria-label="Close chat">✕</button>
      </header>
      <div className="messages">
        {messages.length === 0 && <p className="hint">Ask anything, in Arabic or English.</p>}
        {messages.map((m, i) => (
          <p key={i} className={`msg ${m.role}`} dir="auto">
            {m.content}
          </p>
        ))}
        {busy && <p className="msg assistant typing">…</p>}
        {error && <p className="error">{error}</p>}
      </div>
      <form onSubmit={send}>
        <input
          dir="auto"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a message / اكتب رسالتك"
          maxLength={4000}
        />
        <button type="submit" disabled={busy || !input.trim()}>Send</button>
      </form>
    </div>
  );
}
