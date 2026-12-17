/**
 * Day 15: BOOKINGS. The agent can now DO something, not only answer: check
 * free times, book an appointment and cancel it, from a chat message.
 *
 * Three models:
 *   Service  what can be booked: "Teeth cleaning, 30 min, 150 SAR" (the owner's list).
 *   Slot     one reserved 30-minute block of the calendar. A booking of a 60-minute
 *            service holds 2 slots. A UNIQUE index on (business, start) means the
 *            database itself refuses a second booking at the same time, even when
 *            two customers press "book" in the same millisecond.
 *   Booking  who booked what and when, with a short code ("BK-7Q4M2X") the
 *            customer uses to cancel.
 *
 * Free times are not stored: they are COMPUTED from the opening hours (Day 6,
 * Ramadan and holidays included) minus the reserved slots. So changing the
 * hours on the Settings page changes the free times at once.
 *
 * Today the business has ONE calendar (one chair, one room): two bookings
 * can't overlap. Several staff/rooms = several calendars, a later step.
 */
import { z } from "zod";
import { toMinutes, type HoursForDate } from "./business.js";

/** The size of one slot. Every booking starts on a 30-minute mark and lasts a whole number of slots. */
export const SLOT_MINUTES = 30;
export const SERVICE_MIN_MINUTES = 30;
export const SERVICE_MAX_MINUTES = 240;
export const MAX_SERVICES = 50;

/** A booking must be at least this far in the future (time to prepare). */
export const BOOKING_MIN_NOTICE_MINUTES = 60;
/** And at most this far ahead. */
export const BOOKING_MAX_DAYS_AHEAD = 60;
/** One phone number can hold at most this many upcoming bookings per business (stops a bot filling the calendar). */
export const MAX_UPCOMING_PER_PHONE = 3;

/** "BK-" + 6 characters without look-alikes (no 0/O, 1/I/L). */
export const BOOKING_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const BOOKING_CODE_PATTERN = /^BK-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/;

/** Saudi Arabia has no daylight saving time: local time is always UTC+3. */
const SAUDI_OFFSET = "+03:00";

// ── Services ──────────────────────────────────────────────────

export const serviceSchema = z.object({
  // The name goes into the agent's prompt: one line, no angle brackets.
  name: z
    .string()
    .trim()
    .min(2, "too short")
    .max(80, "too long")
    .regex(/^[^\n\r<>]*$/, "no line breaks or < >"),
  description: z
    .string()
    .trim()
    .max(300, "too long")
    .regex(/^[^<>]*$/, "no < >"),
  durationMinutes: z
    .number()
    .int()
    .min(SERVICE_MIN_MINUTES, "too short")
    .max(SERVICE_MAX_MINUTES, "too long")
    .multipleOf(SLOT_MINUTES, "use steps of 30 minutes"),
  // Money as an INTEGER number of halalas (1 SAR = 100 halalas): no 0.1 + 0.2 rounding errors.
  // null = no fixed price ("price on consultation").
  priceHalalas: z.number().int().min(0).max(10_000_000).nullable(),
  /** Switched off = the agent doesn't offer it; existing bookings stay. */
  active: z.boolean(),
});
export type ServiceInput = z.infer<typeof serviceSchema>;

export interface Service extends ServiceInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}
export interface ServicesResponse {
  services: Service[];
  limits: { maxServices: number };
}
export interface ServiceResponse {
  service: Service;
}

// ── Bookings ──────────────────────────────────────────────────

export const BOOKING_STATUSES = ["booked", "cancelled"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Who made it: the agent on the website, or the agent in the dashboard's test chat. */
export const BOOKING_CHANNELS = ["widget", "test"] as const;
export type BookingChannel = (typeof BOOKING_CHANNELS)[number];

export const BOOKING_SCOPES = ["upcoming", "past", "cancelled"] as const;
export type BookingScope = (typeof BOOKING_SCOPES)[number];

export interface Booking {
  id: string;
  code: string;
  serviceId: string;
  /** Copied at booking time: renaming or deleting the service doesn't change old bookings. */
  serviceName: string;
  durationMinutes: number;
  priceHalalas: number | null;
  start: string; // ISO (UTC)
  end: string;
  date: string; // "2026-12-20", in Saudi Arabia
  time: string; // "16:30", in Saudi Arabia
  customerName: string;
  customerPhone: string; // +9665…
  notes: string;
  status: BookingStatus;
  channel: BookingChannel;
  cancelledBy: "customer" | "staff" | null;
  cancelledAt: string | null;
  createdAt: string;
}
export interface BookingsResponse {
  bookings: Booking[];
}
export interface BookingResponse {
  booking: Booking;
}

// ── Time helpers (pure: the API, the tools and the tests share them) ──

/** "2026-12-20" + 990 (16:30) → the moment in UTC. */
export function saudiTime(date: string, minutes: number): Date {
  return new Date(Date.parse(`${date}T00:00:00${SAUDI_OFFSET}`) + minutes * 60_000);
}

/** 990 → "16:30" (minutes past midnight). */
export const minutesToTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/**
 * Every start time (minutes after midnight of `hours.date`) where a service
 * of `durationMinutes` fits COMPLETELY inside one shift.
 *   shift 16:00–22:00, 60 min → 16:00, 16:30, … 21:00   (21:30 would end at 22:30)
 * An overnight shift (21:00–02:00) belongs to the day it starts. A booking
 * may run past midnight, but must START before it: "00:30 on Thursday" would
 * be ambiguous (Wednesday's night or Thursday's?), so we never offer it.
 */
export function slotStarts(hours: HoursForDate, durationMinutes: number): number[] {
  const starts: number[] = [];
  for (const s of hours.shifts) {
    // Round the opening up to the next 30-minute mark (a 09:15 opening → first slot 09:30).
    const from = Math.ceil(toMinutes(s.from) / SLOT_MINUTES) * SLOT_MINUTES;
    let to = toMinutes(s.to);
    if (to <= toMinutes(s.from)) to += 1440; // overnight
    for (let m = from; m + durationMinutes <= to && m < 1440; m += SLOT_MINUTES) starts.push(m);
  }
  return starts;
}

/** The slot starts (UTC ms) a booking at `start` of `durationMinutes` holds. */
export function slotsOf(start: Date, durationMinutes: number): Date[] {
  return Array.from({ length: durationMinutes / SLOT_MINUTES }, (_, i) => new Date(start.getTime() + i * SLOT_MINUTES * 60_000));
}

/** The free start times on one date: fits a shift, enough notice, and none of its slots is taken. */
export function freeTimes(hours: HoursForDate, durationMinutes: number, taken: Set<number>, now: Date): string[] {
  const earliest = now.getTime() + BOOKING_MIN_NOTICE_MINUTES * 60_000;
  return slotStarts(hours, durationMinutes)
    .filter((m) => {
      const start = saudiTime(hours.date, m);
      return start.getTime() >= earliest && slotsOf(start, durationMinutes).every((s) => !taken.has(s.getTime()));
    })
    .map(minutesToTime);
}

/** "16:30" on "2026-12-20" → 990, if a service of that length can start then (else null). */
export function timeOnDate(hours: HoursForDate, time: string, durationMinutes: number): number | null {
  const m = toMinutes(time);
  return slotStarts(hours, durationMinutes).includes(m) ? m : null;
}

/** 15000 halalas → "150 SAR" / "150.50 SAR". */
export const formatSar = (halalas: number) => `${halalas % 100 ? (halalas / 100).toFixed(2) : halalas / 100} SAR`;

