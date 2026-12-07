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
        <ChatIcon />
        <span className="dot" />
      </button>
    );
  }

  return (
    <div className="panel" role="dialog" aria-label={`${title} chat`}>
      <header>
        <span className="avatar"><ChatIcon size={18} /></span>
        <span className="who">
          <b>{title}</b>
          <span>AI assistant · usually replies instantly</span>
        </span>
        <button className="close" onClick={() => setOpen(false)} aria-label="Close chat">✕</button>
      </header>
      <div className="messages">
        {messages.length === 0 && (
          <div className="welcome">
            <b>Hi! How can we help? 👋</b>
            Ask anything, in Arabic or English.
            <div className="ar" dir="rtl">مرحباً! كيف نقدر نساعدك؟</div>
          </div>
        )}
        {messages.map((m, i) => (
          <p key={i} className={`msg ${m.role}`} dir="auto">
            {m.content}
          </p>
        ))}
        {busy && (
          <p className="msg assistant" aria-label="Typing">
            <span className="typing"><i /><i /><i /></span>
          </p>
        )}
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
        <button type="submit" disabled={busy || !input.trim()} aria-label="Send">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z" /></svg>
        </button>
      </form>
      <div className="brand">Powered by <b>Wakeel AI</b></div>
    </div>
  );
}

function ChatIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
      <path d="M8.5 12h.01M12 12h.01M15.5 12h.01" />
    </svg>
  );
}
