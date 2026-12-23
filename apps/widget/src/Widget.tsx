/**
 * The chat widget on a business's website (Day 11).
 *
 *  - Branding: the business's name, logo and colour come from GET /api/widget/:key.
 *  - Language: Arabic or English, with a switch in the header. Arabic turns the
 *    whole panel right-to-left (dir="rtl") and moves it to the bottom-LEFT corner,
 *    where Arabic readers look first.
 *  - Streaming: the reply appears word by word (Server-Sent Events).
 *  - Sources: "[1]" in the answer becomes a small number, and the cited
 *    documents are listed under the reply.
 *  - The conversation survives moving between pages of the website
 *    (sessionStorage, this tab only).
 *  - Day 12: the chat gets a random id ("cv_…") on its first question; the
 *    server saves every question and answer under it, for the business's Inbox.
 *  - Day 17: an invoice link from the agent (on our own address only) becomes a
 *    button that opens the PDF; any other URL stays plain text.
 *  - Day 18: when the chat is handed over to the business's team
 *    (done.handedOver), the widget asks every few seconds for the team's
 *    replies and shows them with the staff member's name, until the team gives
 *    the chat back to the AI. Polling, not WebSockets: a few small GETs fit
 *    serverless hosting, and it only runs while a person has the chat.
 */
import { Fragment, useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import type { AgentMessage, AgentSource, WidgetConfig } from "@wakeel/shared";
import { WIDGET_POLL_MS } from "@wakeel/shared/stream";
import { AVATAR_PATHS, avatarInitial } from "@wakeel/shared/avatars";
import { splitInvoiceLinks } from "@wakeel/shared/links";
import { WidgetError, type Client } from "./api";
import { TEXTS, type Lang, type Texts } from "./texts";

type Turn = {
  role: "user" | "assistant";
  content: string;
  sources?: AgentSource[]; // only the ones the reply cited
  error?: string; // an error code instead of an answer
  author?: string; // Day 18: a reply from the team (sent to the AI later as "assistant")
};

const MAX_INPUT = 2000; // same limits as the API (agentChatSchema): 2,000 characters a message…
const MAX_SENT = 20; // …and up to 40 messages; the API keeps the last 10 for the model anyway

export function Widget({ client, config, storageKey, initialLang }: { client: Client; config: WidgetConfig; storageKey: string; initialLang: Lang }) {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<Lang>(initialLang);
  const [turns, setTurns] = useState<Turn[]>(() => load(storageKey));
  const [conversationId] = useState(() => conversationIdFor(storageKey));
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const t = TEXTS[lang];
  // Day 18: the team has this chat → ask for their replies. "after" = the newest reply we already show.
  const [team, setTeam] = useState(() => read(`${storageKey}:team`) !== null);
  const after = useRef(read(`${storageKey}:team`) ?? read(`${storageKey}:wait`) ?? new Date(0).toISOString());
  // Day 19: a request (e.g. a cancellation) waits for the team's approval → keep asking for their answer.
  const [waiting, setWaiting] = useState(() => read(`${storageKey}:wait`) !== null);

  // Keep the conversation while the visitor moves between pages.
  useEffect(() => save(storageKey, turns), [storageKey, turns]);

  useEffect(() => {
    if (!team && !waiting) return;
    let stopped = false;
    const tick = async () => {
      if (document.hidden) return; // a tab nobody looks at doesn't need replies every 4 s
      try {
        const u = await client.updates(conversationId, after.current);
        if (stopped) return;
        if (u.messages.length) {
          after.current = u.messages[u.messages.length - 1].at;
          setTurns((all) => [...all, ...u.messages.map((m) => ({ role: "assistant" as const, content: m.text, author: m.author }))]);
        }
        if (u.status === "ai") setTeam(false);
        if (!u.waiting) setWaiting(false);
        write(`${storageKey}:team`, u.status === "ai" ? null : after.current);
        write(`${storageKey}:wait`, u.waiting ? after.current : null);
      } catch {
        // offline for a moment: try again on the next tick
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), WIDGET_POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [team, waiting, client, conversationId, storageKey]);

  // Follow the newest text, inside the panel only (never scroll the website).
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [turns, open]);

  const update = (fn: (last: Turn) => Turn) => setTurns((all) => [...all.slice(0, -1), fn(all[all.length - 1])]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;

    const history: AgentMessage[] = [...turns.filter((x) => !x.error && x.content), { role: "user" as const, content: text }]
      .map(({ role, content }) => ({ role, content }))
      .slice(-MAX_SENT);
    setTurns((all) => [...all, { role: "user", content: text }, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);

    let sources: AgentSource[] = [];
    try {
      await client.ask(history, conversationId, (ev) => {
        if (ev.event === "sources") sources = ev.data.sources;
        else if (ev.event === "delta") update((last) => ({ ...last, content: last.content + ev.data.text }));
        else if (ev.event === "done") {
          update((last) => ({ ...last, sources: ev.data.citations.map((n) => sources[n - 1]).filter(Boolean) }));
          if (ev.data.handedOver) {
            // Day 18: a person has (or will have) this chat. Their replies after NOW are new.
            if (!team) after.current = new Date(Date.now() - 1000).toISOString();
            write(`${storageKey}:team`, after.current);
            setTeam(true);
          }
          if (ev.data.approvalRequested) {
            // Day 19: the team will approve or reject; their answer comes as a message after NOW.
            if (!team && !waiting) after.current = new Date(Date.now() - 1000).toISOString();
            write(`${storageKey}:wait`, after.current);
            setWaiting(true);
          }
        }
        else if (ev.event === "error") update((last) => ({ ...last, error: ev.data.code }));
        // Any other (newer) event: ignore it, so an old widget never breaks on a new server.
      });
    } catch (err) {
      update((last) => ({ ...last, error: err instanceof WidgetError ? err.code : "default" }));
    } finally {
      // Day 18: while a person has the chat the server sends no AI answer: drop the empty bubble.
      setTurns((all) => (all[all.length - 1]?.role === "assistant" && !all[all.length - 1].content && !all[all.length - 1].error ? all.slice(0, -1) : all));
      setBusy(false);
    }
  }

  const rtl = lang === "ar";
  const style = { "--wk": config.color } as CSSProperties;

  if (!open) {
    return (
      <div className={`wk ${rtl ? "rtl" : ""}`} style={style}>
        <button className="bubble" onClick={() => setOpen(true)} aria-label={t.open}>
          <ChatIcon />
          <span className="dot" />
        </button>
      </div>
    );
  }

  const greeting = config.greeting[lang] || t.hello;
  return (
    <div className={`wk ${rtl ? "rtl" : ""}`} style={style} dir={rtl ? "rtl" : "ltr"} lang={lang}>
      <div className="panel" role="dialog" aria-label={config.agent.name}>
        <header>
          <span className="avatar">
            <AgentAvatar config={config} />
          </span>
          {/* Day 14: the agent's name (Agents page), and the business under it. */}
          <span className="who">
            <b dir="auto">{config.agent.name}</b>
            <span dir="auto">{config.name}</span>
          </span>
          <button className="lang" onClick={() => setLang(rtl ? "en" : "ar")} lang={rtl ? "en" : "ar"}>
            {t.switchTo}
          </button>
          <button className="close" onClick={() => setOpen(false)} aria-label={t.close}>
            ✕
          </button>
        </header>

        {team && <p className="team">{t.withTeam}</p>}
        <div className="messages" ref={listRef} aria-live="polite">
          {turns.length === 0 && (
            <div className="welcome">
              <b dir="auto">{greeting}</b>
              {t.helloHint}
            </div>
          )}
          {turns.map((turn, i) =>
            turn.error ? (
              <p key={i} className="error">{errorText(t, turn.error)}</p>
            ) : turn.role === "assistant" && !turn.content && busy && i === turns.length - 1 ? (
              <p key={i} className="msg assistant" aria-label={t.typing}>
                <span className="typing"><i /><i /><i /></span>
              </p>
            ) : (
              <div key={i} className={`msg ${turn.role}${turn.author !== undefined ? " staff" : ""}`}>
                {turn.author !== undefined && <span className="author" dir="auto">{turn.author ? `${turn.author} · ${t.team}` : t.team}</span>}
                <p dir="auto">{turn.role === "assistant" ? withLinks(turn.content, client.origin, t) : turn.content}</p>
                {turn.sources && turn.sources.length > 0 && <Sources sources={turn.sources} t={t} />}
              </div>
            ),
          )}
          {!config.available && <p className="error">{t.unavailable}</p>}
        </div>

        <form onSubmit={send}>
          <input
            dir="auto"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.placeholder}
            aria-label={t.placeholder}
            maxLength={MAX_INPUT}
            disabled={!config.available}
          />
          <button type="submit" disabled={busy || !input.trim() || !config.available} aria-label={t.send}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M22 2 11 13M22 2l-7 20-4-9-9-4z" />
            </svg>
          </button>
        </form>
        <div className="brand" dir="ltr">
          Powered by <b>Wakeel AI</b>
        </div>
      </div>
    </div>
  );
}

/** Day 17: invoice links (our own address only) → a button; the rest → withCitations. */
function withLinks(text: string, origin: string, t: Texts): ReactNode[] {
  return splitInvoiceLinks(text, origin).map((p, i) =>
    p.href ? (
      <a key={i} className="file" href={p.href} target="_blank" rel="noopener noreferrer">📄 {t.invoice}</a>
    ) : (
      <Fragment key={i}>{withCitations(p.text)}</Fragment>
    ),
  );
}

/** "5,500 SAR [1]" → "5,500 SAR" + a small ¹ (also Arabic digits: [١]). */
function withCitations(text: string): ReactNode[] {
  return text.split(/(\[[\d٠-٩ ,،]+\])/).map((part, i) =>
    /^\[[\d٠-٩ ,،]+\]$/.test(part) ? <sup key={i}>{part.slice(1, -1)}</sup> : part,
  );
}

function Sources({ sources, t }: { sources: AgentSource[]; t: Texts }) {
  return (
    <ul className="sources">
      <li className="label">{t.sources}</li>
      {sources.map((s) => (
        <li key={s.n}>
          <sup>{s.n}</sup>
          <bdi>{s.source === "faq" ? t.faq : s.sourceName}</bdi>
          {s.page !== null && ` · ${t.page} ${s.page}`}
        </li>
      ))}
    </ul>
  );
}

function errorText(t: Texts, code: string): string {
  return code in t.errors ? t.errors[code as keyof Texts["errors"]] : t.errors.default;
}

/**
 * This tab's conversation id: "cv_" + 128 random bits (crypto.getRandomValues,
 * the browser's secure random generator), so nobody can guess it. Kept with
 * the messages, so moving between pages continues the SAME conversation.
 */
function conversationIdFor(key: string): string {
  const storeKey = `${key}:cv`;
  try {
    const saved = sessionStorage.getItem(storeKey);
    if (saved && /^cv_[A-Za-z0-9_-]{16,64}$/.test(saved)) return saved;
  } catch {
    // storage blocked: a new id per page load (each page = its own conversation)
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const id = "cv_" + btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  try {
    sessionStorage.setItem(storeKey, id);
  } catch {
    // ignore
  }
  return id;
}

/** Day 18: small values kept in this tab (null = remove). Storage may be blocked: then it lasts this page only. */
function read(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

function load(key: string): Turn[] {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "[]") as Turn[];
  } catch {
    return []; // storage blocked (privacy mode) or broken: start fresh
  }
}

function save(key: string, turns: Turn[]) {
  try {
    sessionStorage.setItem(key, JSON.stringify(turns.filter((x) => x.content || x.error).slice(-40)));
  } catch {
    // storage full or blocked: the chat still works, it just won't survive a page change
  }
}

/** Day 14: the avatar the owner picked: the business logo, the name's first letter, or an icon. */
function AgentAvatar({ config }: { config: WidgetConfig }) {
  const { avatar, name } = config.agent;
  if (avatar === "logo" && config.logoUrl) return <img src={config.logoUrl} alt="" />;
  if (avatar === "initial") return <b className="initial">{avatarInitial(name)}</b>;
  const d = AVATAR_PATHS[avatar === "logo" ? "bot" : avatar]; // no logo uploaded → the bot icon
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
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
