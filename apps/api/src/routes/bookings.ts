/**
 * /api/bookings: the dashboard's Bookings page (Day 15).
 *
 *   GET    /api/bookings?scope=upcoming|past|cancelled   the bookings          any role
 *   POST   /api/bookings/:id/cancel                     cancel (frees slots)  owner, manager
 *   GET    /api/bookings/services                       the services          any role
 *   POST   /api/bookings/services                       add a service         owner, manager
 *   PUT    /api/bookings/services/:id                   edit                  owner, manager
 *   DELETE /api/bookings/services/:id                   delete                owner, manager
 *
 * Bookings are MADE by the agent (tools/bookings.ts); the team sees them here
 * and can cancel one (a customer called). Every query filters by the
 * session's businessId, like everywhere else.
 */
import { Router } from "express";
import { ObjectId, type Filter } from "mongodb";
import {
  BOOKING_SCOPES,
  MAX_SERVICES,
  serviceSchema,
  type BookingResponse,
  type BookingScope,
  type BookingsResponse,
  type ServiceInput,
  type ServiceResponse,
  type ServicesResponse,
} from "@wakeel/shared";
import { collections, type BookingDoc, type ServiceDoc } from "../db/collections.js";
import { AppError, notFound } from "../lib/errors.js";
import { idParam } from "../lib/params.js";
import { toBooking, toService } from "../lib/present.js";
import { authOf, requireAuth, requireRole, sameOrigin } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { cancel } from "../services/bookings.js";

export const bookingsRouter = Router();
bookingsRouter.use(sameOrigin, requireAuth);
const canEdit = requireRole("owner", "manager");

/** At most this many bookings per list (pagination comes with more data). */
const LIST_LIMIT = 200;

// ── Services ──────────────────────────────────────────────────

bookingsRouter.get("/services", async (req, res) => {
  const { services } = await collections();
  const list = await services.find({ businessId: authOf(req).businessId }).sort({ createdAt: 1 }).limit(MAX_SERVICES).toArray();
  res.json({ services: list.map(toService), limits: { maxServices: MAX_SERVICES } } satisfies ServicesResponse);
});

bookingsRouter.post("/services", canEdit, validate(serviceSchema), async (req, res) => {
  const { businessId } = authOf(req);
  const input = req.body as ServiceInput;
  const { services } = await collections();
  if ((await services.countDocuments({ businessId })) >= MAX_SERVICES) {
    throw new AppError(409, "too_many_services", `You can add up to ${MAX_SERVICES} services`, { max: MAX_SERVICES });
  }
  const now = new Date();
  const doc: ServiceDoc = { _id: new ObjectId(), businessId, ...input, createdAt: now, updatedAt: now };
  await services.insertOne(doc);
  res.status(201).json({ service: toService(doc) } satisfies ServiceResponse);
});

bookingsRouter.put("/services/:id", canEdit, validate(serviceSchema), async (req, res) => {
  const { services } = await collections();
  const updated = await services.findOneAndUpdate(
    { _id: idParam(req.params.id, "Service"), businessId: authOf(req).businessId }, // ← _id AND businessId
    { $set: { ...(req.body as ServiceInput), updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!updated) throw notFound("Service");
  res.json({ service: toService(updated) } satisfies ServiceResponse);
});

// Existing bookings keep their copy of the name and length, so deleting a service is safe.
bookingsRouter.delete("/services/:id", canEdit, async (req, res) => {
  const { services } = await collections();
  const { deletedCount } = await services.deleteOne({ _id: idParam(req.params.id, "Service"), businessId: authOf(req).businessId });
  if (!deletedCount) throw notFound("Service");
  res.status(204).end();
});

// ── Bookings ──────────────────────────────────────────────────

bookingsRouter.get("/", async (req, res) => {
  const scope = (BOOKING_SCOPES as readonly string[]).includes(String(req.query.scope)) ? (req.query.scope as BookingScope) : "upcoming";
  const businessId = authOf(req).businessId;
  const now = new Date();
  // Upcoming = soonest first; past and cancelled = most recent first.
  const query: Record<BookingScope, { filter: Filter<BookingDoc>; sort: 1 | -1 }> = {
    upcoming: { filter: { businessId, status: "booked", end: { $gt: now } }, sort: 1 },
    past: { filter: { businessId, status: "booked", end: { $lte: now } }, sort: -1 },
    cancelled: { filter: { businessId, status: "cancelled" }, sort: -1 },
  };
  const { bookings } = await collections();
  const list = await bookings.find(query[scope].filter).sort({ start: query[scope].sort }).limit(LIST_LIMIT).toArray();
  res.json({ bookings: list.map(toBooking) } satisfies BookingsResponse);
});

bookingsRouter.post("/:id/cancel", canEdit, async (req, res) => {
  const { businessId, userId } = authOf(req);
  const { bookings } = await collections();
  const booking = await bookings.findOne({ _id: idParam(req.params.id, "Booking"), businessId });
  if (!booking) throw notFound("Booking");
  if (booking.status !== "booked") throw new AppError(409, "already_cancelled", "This booking is already cancelled");
  const updated = await cancel(booking, { kind: "staff", userId });
  if (!updated) throw new AppError(409, "already_cancelled", "This booking is already cancelled");
  res.json({ booking: toBooking(updated) } satisfies BookingResponse);
});
