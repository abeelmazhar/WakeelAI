/**
 * "Presenters": turn a database document into what the API sends out.
 * This is the ONE place that decides which fields leave the server, so a
 * passwordHash can never slip into a response by accident.
 */
import type { PublicBusiness, PublicUser } from "@wakeel/shared";
import type { BusinessDoc, UserDoc } from "../db/collections.js";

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
  createdAt: b.createdAt.toISOString(),
});
