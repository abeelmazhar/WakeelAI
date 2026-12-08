/**
 * "Presenters": turn a database document into what the API sends out.
 * This is the ONE place that decides which fields leave the server, so a
 * passwordHash can never slip into a response by accident.
 */
import {
  BUSINESS_TIMEZONE,
  defaultSettings,
  type BusinessProfile,
  type Faq,
  type KnowledgeDocument,
  type KnowledgeDocumentDetail,
  type PublicBusiness,
  type PublicUser,
} from "@wakeel/shared";
import type { BusinessDoc, DocumentDoc, FaqDoc, UserDoc } from "../db/collections.js";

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
});

/** Day 7: one document WITH its text, page by page. */
export const toKnowledgeDocumentDetail = (d: DocumentDoc): KnowledgeDocumentDetail => ({ ...toKnowledgeDocument(d), pages: d.pages });

export const toFaq = (f: FaqDoc): Faq => ({
  id: f._id.toHexString(),
  question: f.question,
  answer: f.answer,
  createdAt: f.createdAt.toISOString(),
  updatedAt: f.updatedAt.toISOString(),
});
