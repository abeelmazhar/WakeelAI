/**
 * "Presenters": turn a database document into what the API sends out.
 * This is the ONE place that decides which fields leave the server, so a
 * passwordHash can never slip into a response by accident.
 */
import {
  BUSINESS_TIMEZONE,
  DEFAULT_WIDGET_COLOR,
  defaultSettings,
  type ActionLogEntry,
  type ApprovalSummary,
  type Booking,
  type BusinessProfile,
  type ConversationDetail,
  type ConversationSummary,
  type Faq,
  type IndexInfo,
  type Invoice,
  type Lead,
  type KnowledgeDocument,
  type KnowledgeDocumentDetail,
  type PublicBusiness,
  type PublicUser,
  type Service,
  type WidgetConfig,
  type WidgetSettings,
} from "@wakeel/shared";
import type { ActionLogDoc, ApprovalDoc, BookingDoc, BusinessDoc, ConversationDoc, ServiceDoc, DocumentDoc, FaqDoc, IndexDoc, InvoiceDoc, LeadDoc, UserDoc } from "../db/collections.js";
import { embeddings } from "../services/embeddings.js";
import { CHUNKING } from "../services/chunk.js";

export const toPublicUser = (u: UserDoc): PublicUser => ({
  id: u._id.toHexString(),
  name: u.name,
  email: u.email,
  role: u.role,
  createdAt: u.createdAt.toISOString(),
});

export const toPublicBusiness = (b: BusinessDoc): PublicBusiness => ({
  id: b._id.toHexString(),
  name: b.name,
  slug: b.slug,
  logoUrl: b.logo?.url ?? null,
  createdAt: b.createdAt.toISOString(),
});

/**
 * Day 6: the full settings. Any field an older business doesn't have yet
 * gets its default ("defaults on read"), so the page always gets a complete,
 * valid object.
 */
export function toBusinessProfile(b: BusinessDoc): BusinessProfile {
  const d = defaultSettings(b.name);
  return {
    id: b._id.toHexString(),
    slug: b.slug,
    name: b.name,
    type: b.type ?? d.type,
    city: b.city ?? d.city,
    ...(b.cityOther && { cityOther: b.cityOther }),
    ...(b.phone && { phone: b.phone }),
    ...(b.vatNumber && { vatNumber: b.vatNumber }),
    defaultLanguage: b.defaultLanguage ?? d.defaultLanguage,
    timezone: b.timezone ?? BUSINESS_TIMEZONE,
    weeklyHours: b.weeklyHours ?? d.weeklyHours,
    specialPeriods: b.specialPeriods ?? d.specialPeriods,
    logoUrl: b.logo?.url ?? null,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt?.toISOString() ?? null,
  };
}

/** Day 7: a document for the LIST (no text: the list must stay small). */
export const toKnowledgeDocument = (d: Omit<DocumentDoc, "pages">): KnowledgeDocument => ({
  id: d._id.toHexString(),
  name: d.name,
  kind: d.kind,
  size: d.size,
  pageCount: d.pageCount,
  charCount: d.charCount,
  status: d.status,
  truncated: d.truncated,
  stored: !!d.file,
  uploadedBy: d.uploadedByName,
  createdAt: d.createdAt.toISOString(),
  index: toIndexInfo(d.index, CHUNKING),
});

/** Day 7: one document WITH its text, page by page. */
export const toKnowledgeDocumentDetail = (d: DocumentDoc): KnowledgeDocumentDetail => ({ ...toKnowledgeDocument(d), pages: d.pages });

export const toFaq = (f: FaqDoc): Faq => ({
  id: f._id.toHexString(),
  question: f.question,
  answer: f.answer,
  createdAt: f.createdAt.toISOString(),
  updatedAt: f.updatedAt.toISOString(),
  index: toIndexInfo(f.index),
});

/** Day 8: no index field yet = created before Day 8 = "pending". */
export function toIndexInfo(i: IndexDoc | undefined, chunking?: string): IndexInfo {
  if (!i) return { status: "pending", chunkCount: 0 };
  // Made by another embedding model than the one configured now: its vectors
  // can't be compared with new questions, so it must be indexed again.
  if (i.status === "ready" && i.model && embeddings && i.model !== embeddings.model) return { status: "pending", chunkCount: i.chunkCount };
  // Day 9: a document cut with an older chunk size: same, index it again.
  if (i.status === "ready" && embeddings && chunking && i.chunking !== chunking) return { status: "pending", chunkCount: i.chunkCount };
  return { status: i.status, chunkCount: i.chunkCount, ...(i.error && { error: i.error }), ...(i.indexedAt && { indexedAt: i.indexedAt.toISOString() }) };
}

/** Day 11: the widget settings the owner edits (defaults on read). Needs a key, so call after ensuring one. */
export function toWidgetSettings(b: BusinessDoc & { widget: { key: string } }): WidgetSettings {
  return {
    key: b.widget.key,
    color: b.widget.color ?? DEFAULT_WIDGET_COLOR,
    greeting: b.widget.greeting ?? { en: "", ar: "" },
    allowedOrigins: b.widget.allowedOrigins ?? [],
  };
}

/** Day 11: what ANY website visitor's browser receives. Only public things: name, logo, colours, greeting. */
export function toWidgetConfig(b: BusinessDoc, agent: WidgetConfig["agent"]): WidgetConfig {
  return {
    name: b.name,
    logoUrl: b.logo?.url ?? null,
    agent: { name: agent.name, avatar: agent.avatar }, // Day 14: only what the header shows
    color: b.widget?.color ?? DEFAULT_WIDGET_COLOR,
    greeting: b.widget?.greeting ?? { en: "", ar: "" },
    defaultLanguage: b.defaultLanguage ?? "ar",
    available: !!embeddings,
  };
}

/** Day 12: "7F3A": a short, stable code from the database id (the dashboard shows "Visitor 7F3A"). */
const visitorName = (c: ConversationDoc) => c._id.toHexString().slice(-4).toUpperCase();

/** Day 12: a conversation for the Inbox list (messages left out). */
export const toConversationSummary = (c: Omit<ConversationDoc, "messages">): ConversationSummary => ({
  id: c._id.toHexString(),
  visitor: visitorName(c as ConversationDoc),
  channel: c.channel,
  origin: c.origin,
  language: c.language,
  messageCount: c.messageCount,
  lastMessage: { ...c.lastMessage, at: c.lastMessage.at.toISOString() },
  unanswered: c.unanswered,
  unread: c.unread,
  startedAt: c.startedAt.toISOString(),
  updatedAt: c.updatedAt.toISOString(),
  status: c.status ?? "ai",
  handover: c.handover ? { reason: c.handover.reason, at: c.handover.at.toISOString(), summary: c.handover.summary } : null,
  assignee: c.assignee ? { id: c.assignee.userId.toHexString(), name: c.assignee.name } : null,
});

/** Day 12: one conversation with all its messages. The visitor's cv_ id never leaves the server. */
export const toConversationDetail = (c: ConversationDoc): ConversationDetail => ({
  ...toConversationSummary(c),
  messages: c.messages.map(({ at, authorId: _authorId, ...m }) => ({ ...m, at: at.toISOString() })),
});

/** Day 15. */
export const toService = (s: ServiceDoc): Service => ({
  id: s._id.toHexString(),
  name: s.name,
  description: s.description,
  durationMinutes: s.durationMinutes,
  priceHalalas: s.priceHalalas,
  active: s.active,
  createdAt: s.createdAt.toISOString(),
  updatedAt: s.updatedAt.toISOString(),
});

/** Day 15. The chat it came from (conversationPublicId) stays on the server. */
export const toBooking = (b: BookingDoc): Booking => ({
  id: b._id.toHexString(),
  code: b.code,
  serviceId: b.serviceId.toHexString(),
  serviceName: b.serviceName,
  durationMinutes: b.durationMinutes,
  priceHalalas: b.priceHalalas,
  start: b.start.toISOString(),
  end: b.end.toISOString(),
  date: b.date,
  time: b.time,
  customerName: b.customerName,
  customerPhone: b.customerPhone,
  notes: b.notes,
  status: b.status,
  channel: b.channel,
  cancelledBy: b.cancelledBy ?? null,
  cancelledAt: b.cancelledAt?.toISOString() ?? null,
  createdAt: b.createdAt.toISOString(),
});

/** Day 16. The website chat's "cv_…" id stays on the server, as in the Inbox. */
export const toActionLogEntry = (a: ActionLogDoc): ActionLogEntry => ({
  id: a._id.toHexString(),
  runId: a.runId.toHexString(),
  step: a.step,
  tool: a.tool,
  input: a.input,
  ok: a.ok,
  output: a.output,
  error: a.error ?? null,
  ms: a.ms,
  channel: a.channel,
  createdAt: a.createdAt.toISOString(),
});

/** Day 17. The download token and the customer's phone stay on the server (the PDF masks the phone). */
export const toInvoice = (i: InvoiceDoc): Invoice => ({
  id: i._id.toHexString(),
  number: i.number,
  issuedAt: i.issuedAt.toISOString(),
  vatRatePercent: i.vatRatePercent,
  bookingCode: i.bookingCode,
  appointment: i.appointment,
  customerName: i.customerName,
  lines: i.lines,
  netHalalas: i.netHalalas,
  vatHalalas: i.vatHalalas,
  totalHalalas: i.totalHalalas,
  channel: i.channel,
});

/** Day 17. */
export const toLead = (l: LeadDoc): Lead => ({
  id: l._id.toHexString(),
  customerName: l.customerName,
  customerPhone: l.customerPhone,
  need: l.need,
  status: l.status,
  channel: l.channel,
  createdAt: l.createdAt.toISOString(),
  updatedAt: l.updatedAt.toISOString(),
});

/** Day 19: a request on the Approvals page. The full mobile number is never sent (only the masked one is stored). */
export const toApproval = (a: ApprovalDoc): ApprovalSummary => ({
  id: a._id.toHexString(),
  action: a.action,
  status: a.status,
  booking: a.booking,
  customer: { name: a.customerName, phoneMasked: a.phoneMasked },
  channel: a.channel,
  requestedAt: a.requestedAt.toISOString(),
  decidedAt: a.decidedAt?.toISOString() ?? null,
  decidedBy: a.decidedBy ? { id: a.decidedBy.userId.toHexString(), name: a.decidedBy.name } : null,
  failReason: a.failReason ?? null,
});
