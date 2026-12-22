/**
 * /api/business — the logged-in user's OWN business: profile and settings (Day 6).
 *
 *   GET    /api/business        the full settings                 any role
 *   PUT    /api/business        save the settings (whole object)  owner, manager
 *   PUT    /api/business/logo   upload a logo (raw image body)    owner, manager
 *   DELETE /api/business/logo   remove the logo                   owner, manager
 *   GET    /api/business/widget          widget settings + embed key  any role   (Day 11)
 *   PUT    /api/business/widget          colour, greeting, websites   owner, manager
 *   POST   /api/business/widget/new-key  replace the key (old embeds stop)  owner
 *
 * Multi-tenancy: there is no :id in these URLs at all. The business is ALWAYS
 * the one in the session (req.auth.businessId), so there is nothing to guess
 * or tamper with. Reviewers can read but not change (403).
 */
import { randomBytes } from "node:crypto";
import express, { Router } from "express";
import {
  businessSettingsSchema,
  BUSINESS_TIMEZONE,
  widgetSettingsSchema,
  type BusinessProfile,
  type BusinessSettings,
  type WidgetSettingsResponse,
} from "@wakeel/shared";
import { collections } from "../db/collections.js";
import { AppError, notFound } from "../lib/errors.js";
import { toBusinessProfile, toWidgetSettings } from "../lib/present.js";
import { authOf, requireAuth, requireRole, sameOrigin } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { deleteImage, detectImageType, uploadImage } from "../services/cloudinary.js";

export const businessRouter = Router();
businessRouter.use(sameOrigin, requireAuth);

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB

async function loadMine(businessId: ReturnType<typeof authOf>["businessId"]) {
  const { businesses } = await collections();
  const business = await businesses.findOne({ _id: businessId });
  if (!business) throw notFound("Business");
  return { businesses, business };
}

businessRouter.get("/", async (req, res) => {
  const { business } = await loadMine(authOf(req).businessId);
  res.json({ business: toBusinessProfile(business) satisfies BusinessProfile });
});

/**
 * PUT = replace the whole settings object. The page always sends everything,
 * and zod (the same schema the page used) checks every nested level:
 * weekly hours → each day → each shift, and each Ramadan/Eid period.
 */
businessRouter.put("/", requireRole("owner", "manager"), validate(businessSettingsSchema), async (req, res) => {
  const input = req.body as BusinessSettings; // already cleaned by zod (e.g. phone → +966…)
  const { businessId } = authOf(req);
  const { businesses } = await collections();

  const updated = await businesses.findOneAndUpdate(
    { _id: businessId }, // ← the tenant filter: only ever MY business
    {
      $set: {
        name: input.name,
        type: input.type,
        city: input.city,
        defaultLanguage: input.defaultLanguage,
        timezone: BUSINESS_TIMEZONE,
        weeklyHours: input.weeklyHours,
        specialPeriods: input.specialPeriods,
        updatedAt: new Date(),
        // Optional fields: set them if given…
        ...(input.city === "other" && input.cityOther ? { cityOther: input.cityOther } : {}),
        ...(input.phone ? { phone: input.phone } : {}),
        ...(input.vatNumber ? { vatNumber: input.vatNumber } : {}), // Day 17
      },
      // …and REMOVE them if they were cleared, so an old phone number doesn't linger.
      $unset: {
        ...(input.city === "other" && input.cityOther ? {} : { cityOther: "" }),
        ...(input.phone ? {} : { phone: "" }),
        ...(input.vatNumber ? {} : { vatNumber: "" }),
      },
    },
    { returnDocument: "after" },
  );
  if (!updated) throw notFound("Business");
  res.json({ business: toBusinessProfile(updated) satisfies BusinessProfile });
});

/**
 * Logo upload. The browser sends the file itself as the body
 * (Content-Type: image/png), not JSON and not multipart, so we need no
 * upload library: express.raw() gives us the bytes, capped at 2 MB.
 */
businessRouter.put(
  "/logo",
  requireRole("owner", "manager"),
  express.raw({ type: () => true, limit: MAX_LOGO_BYTES }),
  async (req, res) => {
    const bytes = req.body;
    if (!Buffer.isBuffer(bytes) || bytes.length === 0) throw new AppError(400, "no_file", "Send the image as the request body");
    const type = detectImageType(bytes);
    if (!type) throw new AppError(415, "unsupported_image", "Use a PNG, JPEG or WebP image");

    const { businessId } = authOf(req);
    const { businesses } = await loadMine(businessId);
    // One fixed name per business: a new upload REPLACES the old logo (no orphans).
    const logo = await uploadImage(bytes, type, `wakeel/${businessId.toHexString()}/logo`);
    const updated = await businesses.findOneAndUpdate(
      { _id: businessId },
      { $set: { logo: { ...logo, updatedAt: new Date() }, updatedAt: new Date() } },
      { returnDocument: "after" },
    );
    res.json({ business: toBusinessProfile(updated!) satisfies BusinessProfile });
  },
);

businessRouter.delete("/logo", requireRole("owner", "manager"), async (req, res) => {
  const { businessId } = authOf(req);
  const { businesses, business } = await loadMine(businessId);
  if (business.logo) await deleteImage(business.logo.publicId);
  const updated = await businesses.findOneAndUpdate(
    { _id: businessId },
    { $unset: { logo: "" }, $set: { updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  res.json({ business: toBusinessProfile(updated!) satisfies BusinessProfile });
});

// ── Day 11: website widget ────────────────────────────────────

/** "wk_" + 128 random bits: impossible to guess, safe to show in a page's HTML. */
const newWidgetKey = () => `wk_${randomBytes(16).toString("base64url")}`;

/**
 * The business with a widget key, creating one the first time.
 * The filter `"widget.key": { $exists: false }` makes it safe if two requests
 * arrive at once: only one of them can set the key.
 */
async function withWidgetKey(businessId: ReturnType<typeof authOf>["businessId"]) {
  const { businesses } = await collections();
  await businesses.updateOne({ _id: businessId, "widget.key": { $exists: false } }, { $set: { "widget.key": newWidgetKey() } });
  const business = await businesses.findOne({ _id: businessId });
  if (!business?.widget?.key) throw notFound("Business");
  return business as typeof business & { widget: { key: string } };
}

businessRouter.get("/widget", async (req, res) => {
  const business = await withWidgetKey(authOf(req).businessId);
  res.json({ widget: toWidgetSettings(business) } satisfies WidgetSettingsResponse);
});

businessRouter.put("/widget", requireRole("owner", "manager"), validate(widgetSettingsSchema), async (req, res) => {
  const { color, greeting, allowedOrigins } = req.body as WidgetSettingsResponse["widget"]; // cleaned by zod
  const { businessId } = authOf(req);
  const { businesses } = await collections();
  await withWidgetKey(businessId);
  const updated = await businesses.findOneAndUpdate(
    { _id: businessId },
    { $set: { "widget.color": color, "widget.greeting": greeting, "widget.allowedOrigins": allowedOrigins, updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  res.json({ widget: toWidgetSettings(updated as typeof updated & { widget: { key: string } }) } satisfies WidgetSettingsResponse);
});

/** If the key was copied somewhere it shouldn't be: a new key, and the old embed tag stops working. Owner only. */
businessRouter.post("/widget/new-key", requireRole("owner"), async (req, res) => {
  const { businessId } = authOf(req);
  const { businesses } = await collections();
  const updated = await businesses.findOneAndUpdate(
    { _id: businessId },
    { $set: { "widget.key": newWidgetKey(), updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!updated) throw notFound("Business");
  res.json({ widget: toWidgetSettings(updated as typeof updated & { widget: { key: string } }) } satisfies WidgetSettingsResponse);
});
