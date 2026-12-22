"use client";
/**
 * Day 10: "Try your agent". A chat with the business's support agent, the
 * same agent customers will talk to through the website widget (Day 11).
 *
 * Each reply streams in word by word. Numbers like [1] in the reply are
 * CITATIONS: click one to see the exact piece of the document or FAQ the
 * answer came from. When the agent couldn't find the answer in the business's
 * knowledge it says so, and we show the owner a hint: add an FAQ.
 */
import { Fragment, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import type { AgentAvatar as Avatar, AgentDone, AgentMessage, AgentSource } from "@wakeel/shared";
import { streamAgent } from "@/lib/agentStream";
import { useApiErrors } from "@/i18n/useApiErrors";
import { IconBot, IconFile, IconHelp, IconRefresh, IconSparkle } from "../icons";
import { Button } from "../ui";
import { ToolChips } from "./ToolChips";
import { withInvoiceLinks } from "./InvoiceLinks";
import { AgentAvatar } from "./AgentAvatar";

interface Turn {
  role: "user" | "assistant";
  content: string;
  sources?: AgentSource[];
  done?: AgentDone;
  error?: string;
  streaming?: boolean;
}

/** "[1]", "[2][3]", "[1, 3]", "[١]" → split out so they can be rendered as buttons. */
const CITATION = /(\[[\d٠-٩]+(?:\s*[,،]\s*[\d٠-٩]+)*\])/g;
const toNumbers = (marker: string) =>
  marker
    .slice(1, -1)
    .split(/\s*[,،]\s*/)
    .map((d) => Number(d.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660))));

/** Day 14: `agent` = the saved name + avatar (Agents page), shown in the header. */
export function AgentChat({ agent, logoUrl = null }: { agent?: { name: string; avatar: Avatar }; logoUrl?: string | null }) {
  const { t } = useTranslation();
  const errors = useApiErrors();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the newest words in view while the reply streams in. We scroll the
  // message list itself (not scrollIntoView, which would also scroll the page).
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns]);
  // Leaving the page stops the reply (and the tokens it costs).
  useEffect(() => () => abortRef.current?.abort(), []);

  /** Update the last turn (the assistant reply being written). */
  const patchLast = (fn: (t: Turn) => Turn) => setTurns((all) => [...all.slice(0, -1), fn(all[all.length - 1])]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    const history: AgentMessage[] = [
      ...turns.filter((turn) => !turn.error && turn.content).map((turn) => ({ role: turn.role, content: turn.content })),
      { role: "user", content: question },
    ];
    setTurns((all) => [...all, { role: "user", content: question }, { role: "assistant", content: "", streaming: true }]);
    setInput("");
    setBusy(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      await streamAgent(
        history,
        (e) => {
          if (e.event === "sources") patchLast((turn) => ({ ...turn, sources: e.data.sources }));
          else if (e.event === "delta") patchLast((turn) => ({ ...turn, content: turn.content + e.data.text }));
          else if (e.event === "done") patchLast((turn) => ({ ...turn, done: e.data }));
          else if (e.event === "error") {
            const msg = t(`errors.${e.data.code}` as "errors.unknown_error", { defaultValue: e.data.message });
            patchLast((turn) => ({ ...turn, error: msg }));
          }
        },
        ctrl.signal,
      );
    } catch (err) {
      if (!ctrl.signal.aborted) patchLast((turn) => ({ ...turn, error: errors.message(err) ?? "" }));
    } finally {
      patchLast((turn) => ({ ...turn, streaming: false }));
      setBusy(false);
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(input);
  };
  // Enter sends, Shift+Enter makes a new line (like WhatsApp Web).
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(input);
    }
  };

  const examples = (["a", "b", "c", "d"] as const).map((k) => t(`agent.examples.${k}`));

  return (
    <div className="flex h-[calc(100dvh-13rem)] min-h-[26rem] flex-col rounded-2xl border border-line bg-surface shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        {agent ? (
          <p className="flex min-w-0 items-center gap-2.5">
            <AgentAvatar avatar={agent.avatar} name={agent.name} logoUrl={logoUrl} size={32} />
            <span className="min-w-0 leading-tight">
              <bdi className="block truncate text-sm font-semibold">{agent.name}</bdi>
              <span className="text-xs text-muted">{t("agent.chatTitle")}</span>
            </span>
          </p>
        ) : (
          <p className="flex items-center gap-2 text-sm font-semibold">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300">
              <IconBot width={16} height={16} />
            </span>
            {t("agent.chatTitle")}
          </p>
        )}
        {turns.length > 0 && (
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              setTurns([]);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-muted hover:bg-surface-2 hover:text-ink"
          >
            <IconRefresh width={14} height={14} /> {t("agent.newChat")}
          </button>
        )}
      </div>

      <div ref={listRef} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5" aria-live="polite">
        {turns.length === 0 && (
          <div className="py-6 text-center">
            <p className="text-sm text-muted">{t("agent.empty")}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {examples.map((ex) => (
                <button key={ex} type="button" dir="auto" onClick={() => void send(ex)} className="rounded-full border border-line px-3 py-1.5 text-xs text-muted transition hover:border-brand-300 hover:text-ink">
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}
        {turns.map((turn, i) => (turn.role === "user" ? <UserBubble key={i} text={turn.content} /> : <AgentBubble key={i} turn={turn} />))}
      </div>

      <form onSubmit={onSubmit} className="flex items-end gap-2 border-t border-line p-3">
        <textarea
          dir="auto"
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKey}
          maxLength={2000}
          placeholder={t("agent.placeholder")}
          aria-label={t("agent.placeholder")}
          className="max-h-40 min-h-[44px] flex-1 resize-none rounded-xl border border-line bg-surface px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
        />
        {busy ? (
          <Button type="button" variant="secondary" onClick={() => abortRef.current?.abort()}>
            {t("agent.stop")}
          </Button>
        ) : (
          <Button type="submit" disabled={!input.trim()}>
            {t("agent.send")}
          </Button>
        )}
      </form>
    </div>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p dir="auto" className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-ee-md bg-brand-600 px-4 py-2.5 text-sm leading-6 text-white">
        {text}
      </p>
    </div>
  );
}

function AgentBubble({ turn }: { turn: Turn }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<number | null>(null);
  const cited = new Set(turn.done?.citations ?? []);
  const notAnswered = turn.done && !turn.done.answered;

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="max-w-[85%] rounded-2xl rounded-es-md bg-surface-2 px-4 py-2.5 text-sm leading-6">
        {turn.content ? (
          <p dir="auto" className="whitespace-pre-wrap">
            {withInvoiceLinks(turn.content, (segment) => segment.split(CITATION).map((part, j) =>
              j % 2 === 1 ? (
                <Fragment key={j}>
                  {toNumbers(part).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setOpen(open === n ? null : n)}
                      className="mx-0.5 inline-grid h-5 min-w-5 place-items-center rounded-md bg-brand-100 px-1 align-text-top text-[11px] font-bold text-brand-700 hover:bg-brand-200 dark:bg-brand-900 dark:text-brand-200"
                      aria-label={t("agent.source", { n })}
                    >
                      {n}
                    </button>
                  ))}
                </Fragment>
              ) : (
                <Fragment key={j}>{part}</Fragment>
              ),
            ))}
            {turn.streaming && <span className="ms-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-brand-500 align-middle" aria-hidden />}
          </p>
        ) : turn.streaming && !turn.error ? (
          <span className="flex gap-1 py-1.5" aria-label={t("agent.thinking")}>
            {[0, 1, 2].map((d) => (
              <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-muted/60" style={{ animationDelay: `${d * 120}ms` }} />
            ))}
          </span>
        ) : null}
        {turn.error && <p className="text-red-600 dark:text-red-400">{turn.error}</p>}
      </div>

      {/* Where the answer came from: the sources the reply actually cites. */}
      {turn.done?.answered && turn.sources && (
        <div className="flex max-w-[85%] flex-wrap gap-1.5">
          {turn.sources
            .filter((s) => cited.has(s.n))
            .map((s) => (
              <button
                key={s.n}
                type="button"
                onClick={() => setOpen(open === s.n ? null : s.n)}
                className={`inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-xs transition ${open === s.n ? "border-brand-400 bg-brand-50 text-brand-800 dark:bg-brand-950 dark:text-brand-200" : "border-line text-muted hover:text-ink"}`}
              >
                <span className="font-bold text-brand-700 dark:text-brand-300">{s.n}</span>
                {s.source === "faq" ? <IconHelp width={12} height={12} /> : <IconFile width={12} height={12} />}
                <bdi className="truncate">{s.source === "faq" ? t("knowledge.test.faq") : s.sourceName}</bdi>
                {s.page !== null && <span>· {t("knowledge.search.page", { n: s.page })}</span>}
              </button>
            ))}
        </div>
      )}
      <ToolChips tools={turn.done?.tools} />
      {open !== null && turn.sources?.find((s) => s.n === open) && (
        <blockquote className="max-w-[85%] rounded-xl border-s-4 border-brand-400 bg-surface px-4 py-3 text-xs leading-5 text-muted shadow-sm">
          {turn.sources
            .find((s) => s.n === open)!
            .text.split("\n")
            .map((line, k) => (line.trim() ? <p key={k} dir="auto">{line}</p> : null))}
        </blockquote>
      )}

      {notAnswered && (
        <p className="max-w-[85%] rounded-xl border border-gold-300/60 bg-gold-100/60 px-3 py-2 text-xs text-gold-600 dark:border-gold-400/20 dark:bg-gold-400/10 dark:text-gold-300">
          {t(turn.done!.noAnswer === "no_sources" ? "agent.noSources" : "agent.notInSources")}
        </p>
      )}
      {turn.done && (
        <p className="flex items-center gap-1.5 text-[11px] text-muted">
          {turn.done.answered && <IconSparkle width={11} height={11} />}
          {t("agent.meta", {
            first: ((turn.done.firstTokenMs ?? turn.done.ms) / 1000).toFixed(1),
            tokens: turn.done.usage.totalTokens ?? 0,
          })}
        </p>
      )}
    </div>
  );
}
