/**
 * /api/business — the logged-in user's OWN business: profile and settings (Day 6).
 *
 *   GET    /api/business        the full settings                 any role
 *   PUT    /api/business        save the settings (whole object)  owner, manager
 *   PUT    /api/business/logo   upload a logo (raw image body)    owner, manager
 *   DELETE /api/business/logo   remove the logo                   owner, manager
 *
 * Multi-tenancy: there is no :id in these URLs at all. The business is ALWAYS
 * the one in the session (req.auth.businessId), so there is nothing to guess
 * or tamper with. Reviewers can read but not change (403).
 */
import express, { Router } from "express";
import { businessSettingsSchema, BUSINESS_TIMEZONE, type BusinessProfile, type BusinessSettings } from "@wakeel/shared";
import { collections } from "../db/collections.js";
import { AppError, notFound } from "../lib/errors.js";
import { toBusinessProfile } from "../lib/present.js";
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
      },
      // …and REMOVE them if they were cleared, so an old phone number doesn't linger.
      $unset: {
        ...(input.city === "other" && input.cityOther ? {} : { cityOther: "" }),
        ...(input.phone ? {} : { phone: "" }),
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
