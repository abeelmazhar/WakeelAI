/**
 * "Presenters": turn a database document into what the API sends out.
 * This is the ONE place that decides which fields leave the server, so a
 * passwordHash can never slip into a response by accident.
 */
import {
  BUSINESS_TIMEZONE,
  DEFAULT_WIDGET_COLOR,
  defaultSettings,
  type BusinessProfile,
  type Faq,
  type IndexInfo,
  type KnowledgeDocument,
  type KnowledgeDocumentDetail,
  type PublicBusiness,
  type PublicUser,
  type WidgetConfig,
  type WidgetSettings,
} from "@wakeel/shared";
import type { BusinessDoc, DocumentDoc, FaqDoc, IndexDoc, UserDoc } from "../db/collections.js";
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
export function toWidgetConfig(b: BusinessDoc): WidgetConfig {
  return {
    name: b.name,
    logoUrl: b.logo?.url ?? null,
    color: b.widget?.color ?? DEFAULT_WIDGET_COLOR,
    greeting: b.widget?.greeting ?? { en: "", ar: "" },
    defaultLanguage: b.defaultLanguage ?? "ar",
    available: !!embeddings,
  };
}
