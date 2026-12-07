"use client";
/**
 * Day 6: the pieces of the settings form.
 *
 * Every editor is "controlled": it gets its value from the page's state and
 * calls onChange with a NEW value (never edits the old one). The page holds
 * ONE nested object (the whole settings), so saving sends exactly what you see.
 *
 * Errors come as a flat map of PATHS → message, e.g.
 *   "weeklyHours.sun.shifts.1.from" → "Shifts must be in order…"
 * which is exactly how zod reports problems in a nested schema.
 */
import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import {
  DAYS,
  isOvernight,
  MAX_SHIFTS_PER_DAY,
  SPECIAL_KINDS,
  daysBetween,
  type Day,
  type DayHours,
  type Shift,
  type SpecialPeriod,
  type WeeklyHours,
} from "@wakeel/shared";
import { IconPlus, IconTrash } from "../icons";
import { Card } from "../ui";

export type Errors = Record<string, string>;

// ── Small building blocks ─────────────────────────────────────

export function Section({ icon, title, subtitle, children, action }: { icon: ReactNode; title: string; subtitle: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300">{icon}</span>
          <div>
            <h2 className="font-semibold">{title}</h2>
            <p className="mt-0.5 max-w-xl text-sm text-muted">{subtitle}</p>
          </div>
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

/** An accessible on/off switch. The knob slides to the END side, so it mirrors in Arabic. */
export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${checked ? "bg-brand-600" : "bg-line"}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "start-[22px]" : "start-0.5"}`} />
    </button>
  );
}

export const FieldError = ({ children }: { children?: string }) => (children ? <span className="mt-1 block text-xs text-red-600 dark:text-red-400">{children}</span> : null);

const timeInput =
  "w-[7.5rem] rounded-lg border bg-surface px-2.5 py-1.5 text-sm text-ink outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 disabled:opacity-60";

// ── Shifts (used by weekly days AND special periods) ──────────

export function ShiftsEditor({
  shifts,
  onChange,
  errors,
  path,
  disabled,
}: {
  shifts: Shift[];
  onChange: (s: Shift[]) => void;
  errors: Errors;
  path: string; // e.g. "weeklyHours.sun.shifts"
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const set = (i: number, patch: Partial<Shift>) => onChange(shifts.map((s, k) => (k === i ? { ...s, ...patch } : s)));

  return (
    <div className="space-y-2">
      {shifts.map((s, i) => {
        const fromErr = errors[`${path}.${i}.from`];
        const toErr = errors[`${path}.${i}.to`];
        return (
          <div key={i}>
            {/* Times are always written left-to-right ("09:00 → 13:00"), even in Arabic. */}
            <div className="flex flex-wrap items-center gap-2 rtl:justify-end" dir="ltr">
              <input
                type="time"
                aria-label={t("settings.hours.from")}
                value={s.from}
                disabled={disabled}
                onChange={(e) => set(i, { from: e.target.value })}
                className={`${timeInput} ${fromErr ? "border-red-400" : "border-line"}`}
              />
              <span className="text-muted">→</span>
              <input
                type="time"
                aria-label={t("settings.hours.to")}
                value={s.to}
                disabled={disabled}
                onChange={(e) => set(i, { to: e.target.value })}
                className={`${timeInput} ${toErr ? "border-red-400" : "border-line"}`}
              />
              {s.from && s.to && isOvernight(s) && (
                <span className="rounded-full bg-gold-100 px-2 py-0.5 text-[11px] font-semibold text-gold-600 dark:bg-gold-400/10 dark:text-gold-300">
                  +1 {t("settings.hours.nextDay")}
                </span>
              )}
              {!disabled && (
                <button type="button" onClick={() => onChange(shifts.filter((_, k) => k !== i))} title={t("settings.hours.removeShift")} aria-label={t("settings.hours.removeShift")} className="rounded-lg p-1.5 text-muted hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950">
                  <IconTrash width={16} height={16} />
                </button>
              )}
            </div>
            <FieldError>{fromErr ?? toErr}</FieldError>
          </div>
        );
      })}
      <FieldError>{errors[path]}</FieldError>
      {!disabled && shifts.length < MAX_SHIFTS_PER_DAY && (
        <button
          type="button"
          onClick={() => {
            // A sensible next shift: starts 3 hours after the last one ends.
            const last = shifts.at(-1);
            const start = last ? Math.min(Number(last.to.slice(0, 2)) + 3, 20) : 9;
            const pad = (h: number) => `${String(h).padStart(2, "0")}:00`;
            onChange([...shifts, { from: pad(start), to: pad(Math.min(start + 4, 23)) }]);
          }}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-950"
        >
          <IconPlus width={14} height={14} /> {t("settings.hours.addShift")}
        </button>
      )}
    </div>
  );
}

// ── Weekly hours ──────────────────────────────────────────────

export function WeeklyHoursEditor({ value, onChange, errors, disabled }: { value: WeeklyHours; onChange: (v: WeeklyHours) => void; errors: Errors; disabled?: boolean }) {
  const { t } = useTranslation();
  const setDay = (day: Day, patch: Partial<DayHours>) => onChange({ ...value, [day]: { ...value[day], ...patch } });

  return (
    <div className="divide-y divide-line rounded-xl border border-line">
      {DAYS.map((day) => {
        const d = value[day];
        return (
          <div key={day} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start">
            <div className="flex w-44 shrink-0 items-center gap-3 pt-1">
              <Toggle
                checked={d.open}
                disabled={disabled}
                label={t(`settings.days.${day}`)}
                onChange={(open) => setDay(day, { open, shifts: open && d.shifts.length === 0 ? [{ from: "09:00", to: "17:00" }] : d.shifts })}
              />
              <span className="font-medium">{t(`settings.days.${day}`)}</span>
            </div>
            <div className="flex-1">
              {d.open ? (
                <ShiftsEditor shifts={d.shifts} onChange={(shifts) => setDay(day, { shifts })} errors={errors} path={`weeklyHours.${day}.shifts`} disabled={disabled} />
              ) : (
                <span className="inline-block pt-1.5 text-sm text-muted">{t("settings.hours.closed")}</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Special periods (Ramadan, Eid…) ───────────────────────────

export function SpecialPeriodsEditor({
  value,
  onChange,
  errors,
  disabled,
}: {
  value: SpecialPeriod[];
  onChange: (v: SpecialPeriod[]) => void;
  errors: Errors;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const set = (i: number, patch: Partial<SpecialPeriod>) => onChange(value.map((p, k) => (k === i ? { ...p, ...patch } : p)));

  if (value.length === 0) return <p className="rounded-xl border border-dashed border-line p-5 text-center text-sm text-muted">{t("settings.special.empty")}</p>;

  return (
    <div className="space-y-3">
      {value.map((p, i) => {
        const path = `specialPeriods.${i}`;
        const length = p.startDate && p.endDate ? daysBetween(p.startDate, p.endDate) + 1 : 0;
        return (
          <div key={p.id} className={`rounded-xl border p-4 ${p.kind === "ramadan" ? "border-gold-300/60 bg-gold-100/30 dark:bg-gold-400/5" : "border-line"}`}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-sm">
                <span className="mb-1 block text-xs font-medium text-muted">{t("settings.special.kind")}</span>
                <select
                  value={p.kind}
                  disabled={disabled}
                  onChange={(e) => set(i, { kind: e.target.value as SpecialPeriod["kind"] })}
                  className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-brand-500"
                >
                  {SPECIAL_KINDS.map((k) => <option key={k} value={k}>{t(`settings.kinds.${k}`)}</option>)}
                </select>
              </label>
              {p.kind === "custom" && (
                <label className="block text-sm">
                  <span className="mb-1 block text-xs font-medium text-muted">{t("settings.special.label")}</span>
                  <input
                    dir="auto"
                    value={p.label ?? ""}
                    disabled={disabled}
                    onChange={(e) => set(i, { label: e.target.value })}
                    className={`w-full rounded-lg border bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-brand-500 ${errors[`${path}.label`] ? "border-red-400" : "border-line"}`}
                  />
                  <FieldError>{errors[`${path}.label`]}</FieldError>
                </label>
              )}
              {(["startDate", "endDate"] as const).map((field) => (
                <label key={field} className="block text-sm">
                  <span className="mb-1 block text-xs font-medium text-muted">{t(field === "startDate" ? "settings.special.start" : "settings.special.end")}</span>
                  <input
                    type="date"
                    dir="ltr"
                    value={p[field]}
                    disabled={disabled}
                    onChange={(e) => set(i, { [field]: e.target.value })}
                    className={`w-full rounded-lg border bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-brand-500 rtl:text-right ${errors[`${path}.${field}`] ? "border-red-400" : "border-line"}`}
                  />
                  <FieldError>{errors[`${path}.${field}`]}</FieldError>
                </label>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
              <div className="flex-1 space-y-3">
                <label className="flex items-center gap-2 text-sm">
                  <Toggle checked={p.closed} disabled={disabled} label={t("settings.special.closedAllDays")} onChange={(closed) => set(i, { closed, shifts: !closed && p.shifts.length === 0 ? [{ from: "10:00", to: "16:00" }] : p.shifts })} />
                  {t("settings.special.closedAllDays")}
                  {length > 0 && <span className="text-xs text-muted">· {t("settings.special.days", { count: length })}</span>}
                </label>
                {!p.closed && <ShiftsEditor shifts={p.shifts} onChange={(shifts) => set(i, { shifts })} errors={errors} path={`${path}.shifts`} disabled={disabled} />}
              </div>
              {!disabled && (
                <button type="button" onClick={() => onChange(value.filter((_, k) => k !== i))} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950">
                  <IconTrash width={14} height={14} /> {t("settings.special.remove")}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
