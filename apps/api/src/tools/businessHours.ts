/**
 * Day 13: the first tool. "Are you open on Friday?", "What time do you close
 * today?", "Are you open now?", "Hours during Ramadan?"
 *
 * Why a tool and not a document? Opening hours are DATA the owner keeps on
 * the Settings page (weekly hours + Ramadan/Eid periods), not text in a PDF.
 * They change by date, so the answer must be computed for the exact day, and
 * it must be right: a wrong "we're open" sends a customer to a closed door.
 * The model is bad at calendars; hoursOn() (Day 6) is exact.
 */
import { z } from "zod";
import { addDays, BUSINESS_TIMEZONE, daysBetween, defaultSettings, hoursOn, isOpenAt, isRealDate, localDateParts } from "@wakeel/shared";
import { collections } from "../db/collections.js";
import { defineTool } from "./types.js";

/** How far ahead the agent may look (a year covers next Ramadan/Eid). */
const MAX_DAYS_AHEAD = 366;
const MAX_DAYS = 14;

const input = z.object({
  from: z
    .string()
    .refine(isRealDate, "a date as YYYY-MM-DD")
    .optional()
    .describe("First date to check, YYYY-MM-DD. Leave out for today."),
  days: z.number().int().min(1).max(MAX_DAYS).optional().describe(`How many days to return, 1-${MAX_DAYS}. Default 7.`),
});

export const getBusinessHours = defineTool({
  name: "getBusinessHours",
  description:
    "Get the business's real opening hours, from its settings: whether it is open right now, and the hours for each day " +
    "starting at a date (weekly hours, with Ramadan, Eid and holiday changes already applied). " +
    "Use it for ANY question about opening hours, closing time, which days it is open, or whether it is open now or on a given day.",
  input,
  async run(ctx, { from, days = 7 }) {
    const { businesses } = await collections();
    const b = await businesses.findOne({ _id: ctx.businessId }, { projection: { name: 1, weeklyHours: 1, specialPeriods: 1, timezone: 1 } });
    if (!b) throw new Error("business not found");
    const d = defaultSettings(b.name);
    const settings = { weeklyHours: b.weeklyHours ?? d.weeklyHours, specialPeriods: b.specialPeriods ?? d.specialPeriods };

    const now = localDateParts(ctx.now);
    const start = from ?? now.date;
    // Thrown errors go back to the MODEL (not the customer), which can retry or apologise.
    const ahead = daysBetween(now.date, start);
    if (ahead < -1 || ahead > MAX_DAYS_AHEAD) throw new Error(`from must be between yesterday and ${MAX_DAYS_AHEAD} days ahead (today is ${now.date})`);

    return {
      timezone: b.timezone ?? BUSINESS_TIMEZONE,
      now: { date: now.date, day: now.day, time: `${String(Math.floor(now.minutes / 60)).padStart(2, "0")}:${String(now.minutes % 60).padStart(2, "0")}`, openNow: isOpenAt(settings, ctx.now) },
      days: Array.from({ length: days }, (_, i) => {
        const h = hoursOn(settings, addDays(start, i));
        return {
          date: h.date,
          day: h.day,
          open: h.open,
          // "to" earlier than "from" = closes after midnight (e.g. 20:00–02:00).
          shifts: h.shifts,
          ...(h.period && { specialHours: h.period.label ?? h.period.kind }),
        };
      }),
    };
  },
});
