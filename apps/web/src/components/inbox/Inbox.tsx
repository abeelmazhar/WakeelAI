"use client";
/**
 * Day 12: the Inbox. Every chat visitors had with the agent on the website.
 *
 *   ┌ list ─────────────────┐ ┌ conversation ────────────────────┐
 *   │ [All] [Unread] [Not…] │ │ Visitor 7F3A · clinic.sa          │
 *   │ ● Visitor 7F3A  2 min │ │   visitor: How much is…           │
 *   │   "How much is…"      │ │   agent:   5,500 SAR [1]  FAQ ▸   │
 *   │   Visitor 91C0  1 h   │ │   agent:   I don't have that… ⚠   │
 *   └───────────────────────┘ └──────────────────────────────────┘
 *
 * On a phone only one side shows: the list, or the open conversation with a
 * "back" button. Each side has its own skeleton while it loads.
 */
import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CONVERSATION_FILTERS, type ConversationFilter, type ConversationMessage, type ConversationSummary } from "@wakeel/shared";
import { useApiErrors } from "@/i18n/useApiErrors";
import { useLocale } from "@/i18n/useLocale";
import { useConversation, useConversations, useMarkRead } from "@/queries/conversations";
import { Button, ErrorBox, Skeleton } from "@/components/ui";
import { IconArrow, IconBook, IconChat, IconFile, IconGlobe, IconHelp } from "@/components/icons";
import { ToolChips } from "@/components/agent/ToolChips";
import { withInvoiceLinks } from "@/components/agent/InvoiceLinks";

export function Inbox() {
  const [filter, setFilter] = useState<ConversationFilter>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="grid h-[calc(100dvh-12rem)] min-h-[28rem] overflow-hidden rounded-2xl border border-line bg-surface shadow-sm lg:grid-cols-[340px_1fr]">
      <div className={`min-h-0 flex-col border-line lg:flex lg:border-e ${openId ? "hidden" : "flex"}`}>
        <ConversationList filter={filter} onFilter={setFilter} openId={openId} onOpen={setOpenId} />
      </div>
      <div className={`min-h-0 flex-col lg:flex ${openId ? "flex" : "hidden"}`}>
        {openId ? <ConversationView id={openId} onBack={() => setOpenId(null)} /> : <NothingOpen />}
      </div>
    </div>
  );
}

// ── The list ───────────────────────────────────────────────────

function ConversationList({ filter, onFilter, openId, onOpen }: { filter: ConversationFilter; onFilter: (f: ConversationFilter) => void; openId: string | null; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  const apiErrors = useApiErrors();
  const list = useConversations(filter);
  const rows = list.data?.pages.flatMap((p) => p.conversations) ?? [];
  const unreadCount = list.data?.pages[0]?.unreadCount ?? 0;

  return (
    <>
      <div className="flex gap-1 border-b border-line p-2" role="tablist">
        {CONVERSATION_FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            onClick={() => onFilter(f)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${filter === f ? "bg-brand-50 text-brand-800 dark:bg-brand-950 dark:text-brand-200" : "text-muted hover:bg-surface-2 hover:text-ink"}`}
          >
            {t(`inbox.filters.${f}`)}
            {f === "unread" && unreadCount > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-[10px] font-bold text-white">{unreadCount}</span>}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {list.error ? (
          <div className="p-4">
            <ErrorBox>{apiErrors.message(list.error)}</ErrorBox>
          </div>
        ) : list.isPending ? (
          <ListSkeleton />
        ) : rows.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-muted">{t(filter === "all" ? "inbox.emptyAll" : "inbox.emptyFilter")}</p>
        ) : (
          <ul>
            {rows.map((c) => (
              <li key={c.id}>
                <ConversationRow c={c} active={c.id === openId} onOpen={() => onOpen(c.id)} />
              </li>
            ))}
          </ul>
        )}
        {list.hasNextPage && (
          <div className="p-3 text-center">
            <Button variant="ghost" busy={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
              {t("inbox.more")}
            </Button>
          </div>
        )}
      </div>
    </>
  );
}

function ConversationRow({ c, active, onOpen }: { c: ConversationSummary; active: boolean; onOpen: () => void }) {
  const { t } = useTranslation();
  const { lang } = useLocale();
  return (
    <button type="button" onClick={onOpen} className={`block w-full border-b border-line px-4 py-3 text-start transition ${active ? "bg-brand-50/70 dark:bg-brand-950/60" : "hover:bg-surface-2"}`}>
      <span className="flex items-center gap-2">
        {c.unread && <span className="h-2 w-2 shrink-0 rounded-full bg-brand-600" aria-label={t("inbox.unread")} />}
        <span className={`truncate text-sm ${c.unread ? "font-bold" : "font-semibold"}`}>{visitorLabel(t, c.visitor)}</span>
        <span className="ms-auto shrink-0 text-[11px] text-muted">{timeAgo(c.updatedAt, lang)}</span>
      </span>
      <span className="mt-1 line-clamp-2 block text-xs leading-5 text-muted">
        {c.lastMessage.role === "assistant" && <b className="font-medium">{t("inbox.agent")}: </b>}
        {/* <bdi>: an English message in the Arabic page (or the reverse) keeps its own direction, so "." stays at its end. */}
        <bdi dir="auto">{c.lastMessage.text || t("inbox.noReply")}</bdi>
      </span>
      <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
        <span className="rounded-md bg-surface-2 px-1.5 py-0.5">{t("inbox.messages", { count: c.messageCount })}</span>
        <span className="rounded-md bg-surface-2 px-1.5 py-0.5 uppercase">{c.language}</span>
        {c.unanswered > 0 && (
          <span className="rounded-md bg-gold-100 px-1.5 py-0.5 text-gold-600 dark:bg-gold-400/10 dark:text-gold-300">{t("inbox.unansweredBadge", { count: c.unanswered })}</span>
        )}
      </span>
    </button>
  );
}

// ── One conversation ───────────────────────────────────────────

function ConversationView({ id, onBack }: { id: string; onBack: () => void }) {
  const { t } = useTranslation();
  const { lang, href } = useLocale();
  const apiErrors = useApiErrors();
  const { data: c, error } = useConversation(id);
  const markRead = useMarkRead();
  const { mutate } = markRead;

  // Opening it = the team has seen it.
  useEffect(() => {
    if (c?.unread) mutate(c.id);
  }, [c?.id, c?.unread, mutate]);

  return (
    <>
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <button type="button" onClick={onBack} className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink lg:hidden" aria-label={t("inbox.back")}>
          <IconArrow width={18} height={18} className="rotate-180 rtl:rotate-0" />
        </button>
        {c ? (
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{visitorLabel(t, c.visitor)}</p>
            <p className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
              {c.origin && (
                <span className="inline-flex items-center gap-1" dir="ltr">
                  <IconGlobe width={11} height={11} /> {c.origin.replace(/^https?:\/\//, "")}
                </span>
              )}
              <span>{t("inbox.started", { when: formatTime(c.startedAt, lang) })}</span>
            </p>
          </div>
        ) : (
          !error && <Skeleton className="h-8 w-48" />
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5">
        {error ? (
          <ErrorBox>{apiErrors.message(error)}</ErrorBox>
        ) : !c ? (
          <MessagesSkeleton />
        ) : (
          <>
            {c.messages.map((m, i) => (
              <Message key={i} m={m} lang={lang} />
            ))}
            {c.unanswered > 0 && (
              <Link href={href("/dashboard/knowledge")} className="mx-auto flex w-fit items-center gap-2 rounded-xl border border-line px-3 py-2 text-xs font-semibold text-brand-700 hover:bg-surface-2 dark:text-brand-300">
                <IconBook width={14} height={14} /> {t("inbox.addFaq")}
              </Link>
            )}
          </>
        )}
      </div>
    </>
  );
}

function Message({ m, lang }: { m: ConversationMessage; lang: string }) {
  const { t } = useTranslation();
  const time = <span className="text-[10px] text-muted">{formatTime(m.at, lang)}</span>;

  if (m.role === "user") {
    return (
      <div className="flex flex-col items-end gap-1">
        <p dir="auto" className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-ee-md bg-brand-600 px-4 py-2.5 text-sm leading-6 text-white">
          {m.text}
        </p>
        {time}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      {m.text && (
        <p dir="auto" className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-es-md bg-surface-2 px-4 py-2.5 text-sm leading-6">
          {withInvoiceLinks(m.text, withCitations)}
        </p>
      )}
      {m.sources && m.sources.length > 0 && (
        <div className="flex max-w-[85%] flex-wrap gap-1.5">
          {m.sources.map((s) => (
            <span key={s.n} className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-xs text-muted">
              <span className="font-bold text-brand-700 dark:text-brand-300">{s.n}</span>
              {s.source === "faq" ? <IconHelp width={12} height={12} /> : <IconFile width={12} height={12} />}
              <bdi className="truncate">{s.source === "faq" ? t("knowledge.test.faq") : s.sourceName}</bdi>
              {s.page !== null && <span>· {t("knowledge.search.page", { n: s.page })}</span>}
            </span>
          ))}
        </div>
      )}
      <ToolChips tools={m.tools} />
      {m.error ? (
        <p className="max-w-[85%] rounded-xl border border-red-300/60 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-400/20 dark:bg-red-400/10 dark:text-red-300">
          {t("inbox.failed", { code: m.error })}
        </p>
      ) : (
        m.answered === false && (
          <p className="max-w-[85%] rounded-xl border border-gold-300/60 bg-gold-100/60 px-3 py-2 text-xs text-gold-600 dark:border-gold-400/20 dark:bg-gold-400/10 dark:text-gold-300">
            {t("inbox.notAnswered")}
          </p>
        )
      )}
      {time}
    </div>
  );
}

function NothingOpen() {
  const { t } = useTranslation();
  return (
    <div className="m-auto flex max-w-xs flex-col items-center gap-3 p-8 text-center text-sm text-muted">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300">
        <IconChat />
      </span>
      {t("inbox.pick")}
    </div>
  );
}

// ── Skeletons (one per side) ───────────────────────────────────

function ListSkeleton() {
  return (
    <div aria-busy>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="space-y-2 border-b border-line px-4 py-3">
          <div className="flex justify-between">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-3 w-10" />
          </div>
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-20" />
        </div>
      ))}
    </div>
  );
}

function MessagesSkeleton() {
  return (
    <div className="space-y-4" aria-busy>
      <Skeleton className="ms-auto h-10 w-1/2 rounded-2xl" />
      <Skeleton className="h-20 w-3/4 rounded-2xl" />
      <Skeleton className="ms-auto h-10 w-2/5 rounded-2xl" />
      <Skeleton className="h-14 w-2/3 rounded-2xl" />
    </div>
  );
}

// ── Small helpers ──────────────────────────────────────────────

/** "7F3A" from the API → "Visitor 7F3A" / "زائر 7F3A". */
function visitorLabel(t: ReturnType<typeof useTranslation>["t"], visitor: string) {
  return t("inbox.visitor", { id: visitor });
}

/** "5,500 SAR [1]" → the number as a small badge (also Arabic digits [١]). */
function withCitations(text: string) {
  return text.split(/(\[[\d٠-٩ ,،]+\])/).map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} className="mx-0.5 inline-grid h-5 min-w-5 place-items-center rounded-md bg-brand-100 px-1 align-text-top text-[11px] font-bold text-brand-700 dark:bg-brand-900 dark:text-brand-200">
        {part.slice(1, -1)}
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

const locale = (lang: string) => (lang === "ar" ? "ar-SA-u-nu-latn" : "en-GB");

function formatTime(iso: string, lang: string) {
  return new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

/** "2 min ago", "3 h ago", or a date for older ones. */
function timeAgo(iso: string, lang: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  const rtf = new Intl.RelativeTimeFormat(locale(lang), { numeric: "auto", style: "short" });
  if (minutes < 60) return rtf.format(-Math.max(minutes, 0), "minute");
  if (minutes < 24 * 60) return rtf.format(-Math.round(minutes / 60), "hour");
  return new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "short" }).format(new Date(iso));
}
