/**
 * Day 15: the booking logic, used by the agent's tools AND the dashboard.
 *
 * The rule that matters most: the SERVER decides what is free, never the
 * model. The model may say "book 16:30"; we compute the free times again
 * from the opening hours and the reserved slots, and refuse anything else.
 *
 * Booking = two writes:
 *   1. claim the slots   (insertMany; the unique index refuses a taken one)
 *   2. save the booking
 * If 1 fails half-way (the second slot was just taken), we delete the slots
 * we did claim. If 2 fails, the same. MongoDB transactions could do this too,
 * but they need a replica set session and add latency; "claim, then undo on
 * failure" is simple and the unique index keeps it correct.
 */
import { randomInt } from "node:crypto";
import { ObjectId, MongoServerError } from "mongodb";
import {
  BOOKING_CODE_ALPHABET,
  BOOKING_MAX_DAYS_AHEAD,
  MAX_UPCOMING_PER_PHONE,
  addDays,
  daysBetween,
  defaultSettings,
  freeTimes,
  hoursOn,
  localDateParts,
  minutesToTime,
  saudiTime,
  slotsOf,
  timeOnDate,
  type BookingChannel,
  type BusinessSettings,
  type HoursForDate,
} from "@wakeel/shared";
import { collections, type BookingDoc, type ServiceDoc } from "../db/collections.js";

type Hours = Pick<BusinessSettings, "weeklyHours" | "specialPeriods">;

/** The business's opening hours (defaults for a business that never saved them). */
export async function loadHours(businessId: ObjectId): Promise<Hours> {
  const { businesses } = await collections();
  const b = await businesses.findOne({ _id: businessId }, { projection: { name: 1, weeklyHours: 1, specialPeriods: 1 } });
  if (!b) throw new Error("business not found");
  const d = defaultSettings(b.name);
  return { weeklyHours: b.weeklyHours ?? d.weeklyHours, specialPeriods: b.specialPeriods ?? d.specialPeriods };
}

export async function activeServices(businessId: ObjectId): Promise<ServiceDoc[]> {
  const { services } = await collections();
  return services.find({ businessId, active: true }).sort({ createdAt: 1 }).toArray();
}

/** One of THIS business's active services, or null. The id comes from the model: never trust it to belong to the business. */
export async function findActiveService(businessId: ObjectId, serviceId: string): Promise<ServiceDoc | null> {
  if (!ObjectId.isValid(serviceId)) return null;
  const { services } = await collections();
  return services.findOne({ _id: new ObjectId(serviceId), businessId, active: true });
}

/** Reserved slot starts (UTC ms) between two moments. */
async function takenBetween(businessId: ObjectId, from: Date, to: Date): Promise<Set<number>> {
  const { slots } = await collections();
  const list = await slots.find({ businessId, start: { $gte: from, $lt: to } }, { projection: { start: 1 } }).toArray();
  return new Set(list.map((s) => s.start.getTime()));
}

/** "Is this date bookable at all?" Today … BOOKING_MAX_DAYS_AHEAD. Returns the reason when not. */
export function dateProblem(date: string, now: Date): string | null {
  const today = localDateParts(now).date;
  const ahead = daysBetween(today, date);
  if (ahead < 0) return `${date} is in the past (today is ${today})`;
  if (ahead > BOOKING_MAX_DAYS_AHEAD) return `bookings can be made at most ${BOOKING_MAX_DAYS_AHEAD} days ahead (until ${addDays(today, BOOKING_MAX_DAYS_AHEAD)})`;
  return null;
}

export interface DayAvailability {
  date: string;
  day: HoursForDate["day"];
  open: boolean;
  times: string[];
  specialHours?: string;
}

/** The free start times for a service, for `days` dates from `date`. */
export async function availability(businessId: ObjectId, service: ServiceDoc, date: string, days: number, now: Date): Promise<DayAvailability[]> {
  const hours = await loadHours(businessId);
  // From the start of the first day to the end of the last (+1 day for overnight shifts).
  const taken = await takenBetween(businessId, saudiTime(date, 0), saudiTime(addDays(date, days + 1), 0));
  const today = localDateParts(now).date;
  return Array.from({ length: days }, (_, i) => addDays(date, i))
    .filter((d) => daysBetween(today, d) <= BOOKING_MAX_DAYS_AHEAD)
    .map((d) => {
      const h = hoursOn(hours, d);
      return { date: d, day: h.day, open: h.open, times: freeTimes(h, service.durationMinutes, taken, now), ...(h.period && { specialHours: h.period.label ?? h.period.kind }) };
    });
}

export function newBookingCode(): string {
  return `BK-${Array.from({ length: 6 }, () => BOOKING_CODE_ALPHABET[randomInt(BOOKING_CODE_ALPHABET.length)]).join("")}`;
}

const isDuplicate = (err: unknown) => err instanceof MongoServerError && err.code === 11000;

export interface BookInput {
  service: ServiceDoc;
  date: string;
  time: string;
  customerName: string;
  customerPhone: string; // already normalised (+966…)
  notes: string;
  channel: BookingChannel;
  conversationPublicId?: string;
}

export type BookResult =
  | { ok: true; booking: BookingDoc }
  | { ok: false; reason: "not_open" | "too_soon" | "slot_taken" | "too_many_bookings" | "date_not_allowed"; message: string; alternatives?: string[] };

/**
 * Book `time` on `date` for `service`, after checking EVERYTHING again on the
 * server: date range, opening hours, notice, the phone's booking limit, and
 * (atomically, by the unique index) that no slot is taken.
 */
export async function book(businessId: ObjectId, input: BookInput, now: Date): Promise<BookResult> {
  const problem = dateProblem(input.date, now);
  if (problem) return { ok: false, reason: "date_not_allowed", message: problem };

  const hours = hoursOn(await loadHours(businessId), input.date);
  const minutes = timeOnDate(hours, input.time, input.service.durationMinutes);
  const alternatives = async () =>
    freeTimes(hours, input.service.durationMinutes, await takenBetween(businessId, saudiTime(input.date, 0), saudiTime(addDays(input.date, 2), 0)), now).slice(0, 5);
  if (minutes === null) return { ok: false, reason: "not_open", message: `${input.time} on ${input.date} is not a bookable time for this service (outside the opening hours, or not on a 30-minute mark)`, alternatives: await alternatives() };

  const start = saudiTime(input.date, minutes);
  if (!freeTimes(hours, input.service.durationMinutes, new Set(), now).includes(minutesToTime(minutes))) {
    return { ok: false, reason: "too_soon", message: "that time is too soon or already passed", alternatives: await alternatives() };
  }

  const { bookings, slots } = await collections();
  const upcoming = await bookings.countDocuments({ businessId, customerPhone: input.customerPhone, status: "booked", start: { $gte: now } });
  if (upcoming >= MAX_UPCOMING_PER_PHONE) {
    return { ok: false, reason: "too_many_bookings", message: `this phone number already has ${upcoming} upcoming bookings (the limit is ${MAX_UPCOMING_PER_PHONE})` };
  }

  // 1. Claim the slots. The unique index refuses a slot that is already reserved.
  const bookingId = new ObjectId();
  const created = new Date();
  try {
    await slots.insertMany(
      slotsOf(start, input.service.durationMinutes).map((s) => ({ _id: new ObjectId(), businessId, start: s, bookingId, createdAt: created })),
      { ordered: true }, // stop at the first taken slot
    );
  } catch (err) {
    await slots.deleteMany({ bookingId }); // undo the ones we did claim
    if (isDuplicate(err)) return { ok: false, reason: "slot_taken", message: "that time was just taken", alternatives: await alternatives() };
    throw err;
  }

  // 2. Save the booking (a new code if the random one already exists).
  for (let attempt = 0; ; attempt++) {
    const doc: BookingDoc = {
      _id: bookingId,
      businessId,
      code: newBookingCode(),
      serviceId: input.service._id,
      serviceName: input.service.name,
      durationMinutes: input.service.durationMinutes,
      priceHalalas: input.service.priceHalalas,
      start,
      end: new Date(start.getTime() + input.service.durationMinutes * 60_000),
      date: input.date,
      time: minutesToTime(minutes),
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      notes: input.notes,
      status: "booked",
      channel: input.channel,
      ...(input.conversationPublicId && { conversationPublicId: input.conversationPublicId }),
      createdAt: created,
    };
    try {
      await bookings.insertOne(doc);
      return { ok: true, booking: doc };
    } catch (err) {
      if (isDuplicate(err) && attempt < 3) continue; // the code collided: 31^6 ≈ 887 million codes, so this is rare
      await slots.deleteMany({ bookingId });
      throw err;
    }
  }
}

/** Cancel a booking: status → cancelled, and its slots are freed for others. */
/** by: the customer (Day 19: asked in the chat, then `approvedBy` someone on the team) or staff from the dashboard. */
export async function cancel(booking: BookingDoc, by: { kind: "customer"; approvedBy?: ObjectId } | { kind: "staff"; userId: ObjectId }): Promise<BookingDoc | null> {
  const { bookings, slots } = await collections();
  const now = new Date();
  const updated = await bookings.findOneAndUpdate(
    { _id: booking._id, businessId: booking.businessId, status: "booked" }, // only once
    { $set: { status: "cancelled", cancelledBy: by.kind, cancelledAt: now, ...(by.kind === "staff" ? { cancelledByUser: by.userId } : by.approvedBy && { cancelledByUser: by.approvedBy }) } },
    { returnDocument: "after" },
  );
  if (updated) await slots.deleteMany({ bookingId: booking._id, businessId: booking.businessId });
  return updated;
}
