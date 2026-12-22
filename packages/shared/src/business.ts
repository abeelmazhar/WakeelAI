/**
 * Day 6: business profile + settings — the rules, written ONCE.
 *
 * The same zod schema is used:
 *   - by the dashboard, to check the form BEFORE sending (instant errors), and
 *   - by the API, to check it AGAIN (never trust the network).
 * And the same helpers (hoursOn, isOpenAt) will be used by the AI agent on
 * Day 15 to answer "are you open now?" and to book appointments.
 *
 * Shape (a NESTED schema: objects inside objects inside arrays):
 *
 *   settings
 *   ├─ name, type, city, cityOther?, phone?, defaultLanguage
 *   ├─ weeklyHours
 *   │   ├─ sun: { open, shifts: [ { from: "09:00", to: "13:00" }, { from: "16:00", to: "22:00" } ] }
 *   │   ├─ mon … sat
 *   └─ specialPeriods: [ { kind: "ramadan", startDate, endDate, closed, shifts: [...] }, ... ]
 */
import { z } from "zod";
import { VAT_NUMBER_PATTERN } from "./invoice.js";

// ── Lists ─────────────────────────────────────────────────────

export const BUSINESS_TYPES = [
  "clinic",
  "dental",
  "pharmacy",
  "salon",
  "restaurant",
  "cafe",
  "retail",
  "auto",
  "real_estate",
  "education",
  "services",
  "other",
] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

/** Main Saudi cities. "other" lets the owner type any city. */
export const CITIES = [
  "riyadh",
  "jeddah",
  "makkah",
  "madinah",
  "dammam",
  "khobar",
  "dhahran",
  "al_ahsa",
  "taif",
  "abha",
  "khamis_mushait",
  "tabuk",
  "buraidah",
  "hail",
  "jazan",
  "najran",
  "yanbu",
  "jubail",
  "other",
] as const;
export type City = (typeof CITIES)[number];

/** The Saudi week starts on Sunday (same order as JavaScript's getDay(): 0 = Sunday). */
export const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type Day = (typeof DAYS)[number];

export const LANGUAGES = ["ar", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

/** Saudi Arabia has one time zone and no daylight saving time. */
export const BUSINESS_TIMEZONE = "Asia/Riyadh";

export const SPECIAL_KINDS = ["ramadan", "eid_al_fitr", "eid_al_adha", "national_day", "founding_day", "custom"] as const;
export type SpecialKind = (typeof SPECIAL_KINDS)[number];

export const MAX_SHIFTS_PER_DAY = 3;
export const MAX_SPECIAL_PERIODS = 20;
export const MAX_PERIOD_DAYS = 60;

// ── Small helpers (time and dates as plain strings) ───────────

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/; // "09:00" … "23:59"
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/; // "2027-02-08"

/** "13:30" → 810 (minutes after midnight). */
export const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** A shift whose end is EARLIER than its start runs past midnight (e.g. Ramadan 21:00 → 02:00). */
export const isOvernight = (s: { from: string; to: string }) => toMinutes(s.to) < toMinutes(s.from);

export const isRealDate = (d: string) => DATE_RE.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);

/** Whole days between two "YYYY-MM-DD" dates. */
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/**
 * Custom checks report a stable `rule` (like the built-in ones on Day 5), so
 * the dashboard can show the error in Arabic or English.
 */
type Ctx = z.RefinementCtx;
const issue = (ctx: Ctx, path: (string | number)[], rule: string, message: string) =>
  ctx.addIssue({ code: "custom", path, message, params: { rule } });

// ── Schemas ───────────────────────────────────────────────────

const timeSchema = z.string().refine((t) => TIME_RE.test(t), { message: "use HH:MM (24-hour)", params: { rule: "invalid_time" } });
const dateSchema = z.string().refine(isRealDate, { message: "use YYYY-MM-DD", params: { rule: "invalid_date" } });

/** One opening block, e.g. 09:00–13:00. */
export const shiftSchema = z
  .object({ from: timeSchema, to: timeSchema })
  .superRefine((s, ctx) => {
    if (s.from === s.to) issue(ctx, ["to"], "time_order", "closing time must differ from opening time");
  });
export type Shift = z.infer<typeof shiftSchema>;

/**
 * Checks a list of shifts for ONE day: in order, no overlap, and only the
 * LAST one may run past midnight. Used by weekly days and special periods.
 */
function checkShifts(shifts: Shift[], ctx: Ctx, path: (string | number)[]) {
  for (let i = 0; i < shifts.length; i++) {
    const s = shifts[i];
    if (isOvernight(s) && i !== shifts.length - 1) {
      issue(ctx, [...path, i, "to"], "overnight_last", "only the last shift of a day can end after midnight");
    }
    if (i > 0 && toMinutes(s.from) < toMinutes(shifts[i - 1].to) && !isOvernight(shifts[i - 1])) {
      issue(ctx, [...path, i, "from"], "overlap", "this shift starts before the previous one ends");
    }
    if (i > 0 && toMinutes(s.from) <= toMinutes(shifts[i - 1].from)) {
      issue(ctx, [...path, i, "from"], "overlap", "shifts must be in order, earliest first");
    }
  }
}

/** One weekday: closed, or open with 1–3 shifts (Saudi split shifts: morning + evening). */
export const dayHoursSchema = z
  .object({
    open: z.boolean(),
    shifts: z.array(shiftSchema).max(MAX_SHIFTS_PER_DAY),
  })
  .superRefine((d, ctx) => {
    if (d.open && d.shifts.length === 0) issue(ctx, ["shifts"], "required_shift", "add at least one shift or mark the day closed");
    if (d.open) checkShifts(d.shifts, ctx, ["shifts"]);
  });
export type DayHours = z.infer<typeof dayHoursSchema>;

export const weeklyHoursSchema = z.object({
  sun: dayHoursSchema,
  mon: dayHoursSchema,
  tue: dayHoursSchema,
  wed: dayHoursSchema,
  thu: dayHoursSchema,
  fri: dayHoursSchema,
  sat: dayHoursSchema,
});
export type WeeklyHours = z.infer<typeof weeklyHoursSchema>;

/**
 * Different hours for a date range: Ramadan, Eid, National Day…
 * The same hours apply to every day of the period (closed, or the given shifts).
 * It OVERRIDES the weekly hours on those dates.
 */
export const specialPeriodSchema = z
  .object({
    id: z.string().min(1).max(40),
    kind: z.enum(SPECIAL_KINDS),
    label: z.string().trim().max(60).optional(),
    startDate: dateSchema,
    endDate: dateSchema,
    closed: z.boolean(),
    shifts: z.array(shiftSchema).max(MAX_SHIFTS_PER_DAY),
  })
  .superRefine((p, ctx) => {
    if (p.kind === "custom" && !p.label) issue(ctx, ["label"], "required", "give this period a name");
    if (isRealDate(p.startDate) && isRealDate(p.endDate)) {
      const days = daysBetween(p.startDate, p.endDate);
      if (days < 0) issue(ctx, ["endDate"], "date_order", "the end date is before the start date");
      else if (days >= MAX_PERIOD_DAYS) issue(ctx, ["endDate"], "period_too_long", `a period can be at most ${MAX_PERIOD_DAYS} days`);
    }
    if (!p.closed && p.shifts.length === 0) issue(ctx, ["shifts"], "required_shift", "add at least one shift or mark it closed");
    if (!p.closed) checkShifts(p.shifts, ctx, ["shifts"]);
  });
export type SpecialPeriod = z.infer<typeof specialPeriodSchema>;

/**
 * Saudi phone numbers, normalised to international format (E.164):
 *   "055 123 4567" / "0551234567" / "+966551234567" → "+966551234567"
 *   "011 234 5678" (Riyadh landline)                → "+966112345678"
 */
export function normalizeSaudiPhone(raw: string): string | null {
  const digits = raw.replace(/[\s\-().]/g, "");
  if (/^05\d{8}$/.test(digits)) return `+966${digits.slice(1)}`; // mobile
  if (/^0(1[1-7]|1)\d{7}$/.test(digits)) return `+966${digits.slice(1)}`; // landline 01x
  if (/^9665\d{8}$/.test(digits) || /^9661\d{8}$/.test(digits)) return `+${digits}`;
  if (/^\+9665\d{8}$/.test(digits) || /^\+9661\d{8}$/.test(digits)) return digits;
  if (/^8001\d{6}$|^9200\d{5}$/.test(digits)) return digits; // toll-free 800 / unified 9200
  return null;
}

const phoneSchema = z
  .string()
  .trim()
  .max(20)
  .transform((v, ctx) => {
    if (v === "") return undefined; // optional: empty = no phone
    const normalized = normalizeSaudiPhone(v);
    if (!normalized) {
      issue(ctx, [], "invalid_phone", "enter a Saudi number, e.g. 05XXXXXXXX or +9665XXXXXXXX");
      return z.NEVER;
    }
    return normalized;
  })
  .optional();

/** Day 17: the VAT registration number, printed on invoices. Optional: empty = no invoices. */
const vatNumberSchema = z
  .string()
  .trim()
  .max(20)
  .transform((v, ctx) => {
    const digits = v.replace(/[\s-]/g, "");
    if (digits === "") return undefined;
    if (!VAT_NUMBER_PATTERN.test(digits)) {
      issue(ctx, [], "invalid_vat", "a Saudi VAT number has 15 digits and starts and ends with 3");
      return z.NEVER;
    }
    return digits;
  })
  .optional();

/** Everything on the settings page except the logo (which has its own upload endpoint). */
export const businessSettingsSchema = z
  .object({
    name: z.string().trim().min(2, "too short").max(80, "too long"),
    type: z.enum(BUSINESS_TYPES),
    city: z.enum(CITIES),
    cityOther: z.string().trim().max(60).optional(),
    phone: phoneSchema,
    vatNumber: vatNumberSchema, // Day 17
    defaultLanguage: z.enum(LANGUAGES),
    weeklyHours: weeklyHoursSchema,
    specialPeriods: z.array(specialPeriodSchema).max(MAX_SPECIAL_PERIODS),
  })
  .superRefine(
    (s, ctx) => {
      if (s.city === "other" && !s.cityOther) issue(ctx, ["cityOther"], "required", "type the city name");
      // Two special periods on the same day would be ambiguous: which hours win?
      const periods = Array.isArray(s.specialPeriods) ? s.specialPeriods : [];
      const sorted = periods
        .map((p, i) => ({ p, i }))
        .filter(({ p }) => p && isRealDate(p.startDate) && isRealDate(p.endDate))
        .sort((a, b) => a.p.startDate.localeCompare(b.p.startDate));
      for (let k = 1; k < sorted.length; k++) {
        if (sorted[k].p.startDate <= sorted[k - 1].p.endDate) {
          issue(ctx, ["specialPeriods", sorted[k].i, "startDate"], "period_overlap", "overlaps another special period");
        }
      }
    },
    // By default zod skips a whole-object check when a field inside already
    // failed (the data might be the wrong shape). `when: () => true` runs it
    // anyway, so the user sees ALL problems after ONE save, not one batch at a
    // time. That's why the code above is defensive about the data's shape.
    { when: () => true },
  );
/** What the form sends (phone may be "055…"). */
export type BusinessSettingsInput = z.input<typeof businessSettingsSchema>;
/** What the API stores (phone normalised to +966…). */
export type BusinessSettings = z.output<typeof businessSettingsSchema>;

/** GET /api/business — settings + read-only facts. */
export interface BusinessProfile extends BusinessSettings {
  id: string;
  slug: string;
  logoUrl: string | null;
  timezone: string;
  createdAt: string;
  updatedAt: string | null;
}

// ── Defaults for a brand-new business ─────────────────────────

const split = (): DayHours => ({ open: true, shifts: [{ from: "09:00", to: "13:00" }, { from: "16:00", to: "22:00" }] });

/** A common Saudi pattern: split shifts, Friday evening only. The owner edits it on Day 1. */
export function defaultWeeklyHours(): WeeklyHours {
  return { sun: split(), mon: split(), tue: split(), wed: split(), thu: split(), fri: { open: true, shifts: [{ from: "16:00", to: "22:00" }] }, sat: split() };
}

export function defaultSettings(name: string): BusinessSettings {
  return { name, type: "other", city: "riyadh", defaultLanguage: "ar", weeklyHours: defaultWeeklyHours(), specialPeriods: [] };
}

// ── "What are the hours on this date?" ────────────────────────

/** The date and weekday IN SAUDI ARABIA for a moment in time (the server may run in another time zone). */
export function localDateParts(at: Date, timeZone = BUSINESS_TIMEZONE): { date: string; day: Day; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    day: parts.weekday.slice(0, 3).toLowerCase() as Day,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

const dayOfDate = (date: string): Day => DAYS[new Date(`${date}T12:00:00Z`).getUTCDay()];

export interface HoursForDate {
  date: string;
  day: Day;
  open: boolean;
  shifts: Shift[];
  /** Set when a special period (Ramadan, Eid…) replaced the weekly hours. */
  period?: Pick<SpecialPeriod, "id" | "kind" | "label">;
}

/** The hours for one calendar date ("2027-02-10"): a special period wins over the weekly hours. */
export function hoursOn(settings: Pick<BusinessSettings, "weeklyHours" | "specialPeriods">, date: string): HoursForDate {
  const day = dayOfDate(date);
  const period = settings.specialPeriods.find((p) => p.startDate <= date && date <= p.endDate);
  if (period) {
    return {
      date,
      day,
      open: !period.closed,
      shifts: period.closed ? [] : period.shifts,
      period: { id: period.id, kind: period.kind, label: period.label },
    };
  }
  const weekly = settings.weeklyHours[day];
  return { date, day, open: weekly.open, shifts: weekly.open ? weekly.shifts : [] };
}

/** "2027-02-10" + 1 → "2027-02-11" */
export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * Is the business open at this moment? Checks today's shifts AND yesterday's
 * overnight shift (open Wednesday 21:00 → 02:00 means open at 01:00 on Thursday).
 */
export function isOpenAt(settings: Pick<BusinessSettings, "weeklyHours" | "specialPeriods">, at: Date = new Date()): boolean {
  const now = localDateParts(at);
  const today = hoursOn(settings, now.date);
  for (const s of today.shifts) {
    const from = toMinutes(s.from);
    const to = toMinutes(s.to);
    if (isOvernight(s) ? now.minutes >= from : now.minutes >= from && now.minutes < to) return true;
  }
  const yesterday = hoursOn(settings, addDays(now.date, -1));
  const last = yesterday.shifts.at(-1);
  return !!last && isOvernight(last) && now.minutes < toMinutes(last.to);
}

// ── Ramadan and Eid dates (Umm al-Qura calendar) ──────────────

/**
 * Hijri (Islamic) date of a Gregorian date, using the UMM AL-QURA calendar,
 * Saudi Arabia's official one. Built into every modern browser and Node.js
 * (Intl), so no library and no API call is needed.
 */
let hijriFormat: Intl.DateTimeFormat | undefined;
export function hijriOf(date: string): { year: number; month: number; day: number } {
  hijriFormat ??= new Intl.DateTimeFormat("en-US-u-ca-islamic-umalqura", { timeZone: "UTC", year: "numeric", month: "numeric", day: "numeric" });
  const parts = Object.fromEntries(
    hijriFormat
      .formatToParts(new Date(`${date}T12:00:00Z`))
      .map((p) => [p.type, p.value]),
  );
  return { year: parseInt(parts.year, 10), month: Number(parts.month), day: Number(parts.day) };
}

/**
 * Suggested special periods for the next Ramadan, Eid al-Fitr and Eid al-Adha
 * after `fromDate`, plus Founding Day (22 Feb) and National Day (23 Sep).
 *
 * Ramadan and the Eids follow the MOON: the real dates are announced after
 * the moon sighting and can move by a day, so these are SUGGESTIONS the owner
 * confirms.
 */
export function suggestSpecialPeriods(fromDate: string): Omit<SpecialPeriod, "id">[] {
  const found: Partial<Record<"ramadan" | "eid_al_fitr" | "eid_al_adha", { start: string; end: string }>> = {};
  const mark = (key: keyof typeof found, date: string) => {
    const f = found[key];
    if (!f) found[key] = { start: date, end: date };
    else if (addDays(f.end, 1) === date) f.end = date; // only extend a continuous run
  };
  // ~13 months ahead: always includes the next Ramadan and both Eids.
  for (let i = 0; i < 400; i++) {
    const date = addDays(fromDate, i);
    const h = hijriOf(date);
    if (h.month === 9) mark("ramadan", date);
    if (h.month === 10 && h.day <= 3) mark("eid_al_fitr", date); // 1–3 Shawwal
    if (h.month === 12 && h.day >= 10 && h.day <= 13) mark("eid_al_adha", date); // 10–13 Dhu al-Hijjah
  }
  // Keep only complete runs (if today is mid-Ramadan, the remaining days still count).
  const moonPeriods = (["ramadan", "eid_al_fitr", "eid_al_adha"] as const)
    .filter((k) => found[k])
    .map((kind) => ({
      kind,
      startDate: found[kind]!.start,
      endDate: found[kind]!.end,
      // A typical pattern: Ramadan opens late and stays open after Iftar; Eid closed.
      closed: kind !== "ramadan",
      shifts: kind === "ramadan" ? [{ from: "10:00", to: "16:00" }, { from: "21:00", to: "02:00" }] : [],
    }));

  const nextFixed = (mmdd: string) => {
    const year = Number(fromDate.slice(0, 4));
    const thisYear = `${year}-${mmdd}`;
    return thisYear >= fromDate ? thisYear : `${year + 1}-${mmdd}`;
  };
  const fixed = [
    { kind: "founding_day" as const, date: nextFixed("02-22") },
    { kind: "national_day" as const, date: nextFixed("09-23") },
  ]
    // Skip a national holiday that falls inside Ramadan/Eid (e.g. Founding Day 2027): periods can't overlap.
    .filter(({ date }) => !moonPeriods.some((p) => p.startDate <= date && date <= p.endDate))
    .map(({ kind, date }) => ({ kind, startDate: date, endDate: date, closed: true, shifts: [] }));

  return [...moonPeriods, ...fixed].sort((a, b) => a.startDate.localeCompare(b.startDate));
}
