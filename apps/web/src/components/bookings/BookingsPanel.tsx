"use client";
/**
 * Day 15: the bookings the agent made, grouped by day.
 * Three lists: upcoming (soonest first), past and cancelled (latest first).
 * Owners and managers can cancel an upcoming booking (a customer called):
 * the booking is kept as "cancelled" and its time becomes free again.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BOOKING_SCOPES, type Booking, type BookingScope } from "@wakeel/shared";
import { useBookings, useCancelBooking } from "@/queries/bookings";
import { useApiErrors } from "@/i18n/useApiErrors";
import { IconBot, IconClock } from "../icons";
import { buttonClass, Card, ErrorBox, SkeletonRows } from "../ui";
import { formatDay, formatTime, useDuration } from "./format";

export function BookingsPanel({ canEdit, hasServices }: { canEdit: boolean; hasServices: boolean }) {
  const { t, i18n } = useTranslation();
  const apiErrors = useApiErrors();
  const [scope, setScope] = useState<BookingScope>("upcoming");
  const query = useBookings(scope);
  const bookings = query.data;

  // Group by date, keeping the order the API sent.
  const days = new Map<string, Booking[]>();
  for (const b of bookings ?? []) days.set(b.date, [...(days.get(b.date) ?? []), b]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {BOOKING_SCOPES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setScope(s)}
            aria-pressed={scope === s}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${scope === s ? "border-brand-500 bg-brand-50 text-brand-800 dark:bg-brand-950 dark:text-brand-200" : "border-line text-muted hover:text-ink"}`}
          >
            {t(`bookings.scopes.${s}`)}
          </button>
        ))}
      </div>

      {query.error ? (
        <ErrorBox>{apiErrors.message(query.error)}</ErrorBox>
      ) : !bookings ? (
        <SkeletonRows rows={3} />
      ) : bookings.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted">{scope === "upcoming" && !hasServices ? t("bookings.emptyNoServices") : t(`bookings.empty.${scope}`)}</Card>
      ) : (
        [...days].map(([date, list]) => (
          <section key={date}>
            <h3 className="mb-2 text-sm font-semibold text-muted">{formatDay(date, i18n.language)}</h3>
            <ul className="space-y-2">
              {list.map((b) => (
                <BookingRow key={b.id} booking={b} canCancel={canEdit && scope === "upcoming"} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

function BookingRow({ booking: b, canCancel }: { booking: Booking; canCancel: boolean }) {
  const { t, i18n } = useTranslation();
  const apiErrors = useApiErrors();
  const duration = useDuration();
  const [confirming, setConfirming] = useState(false);
  const cancel = useCancelBooking();

  return (
    <li>
      <Card className="flex flex-wrap items-start gap-4 p-4">
        <div className="w-20 shrink-0">
          <p className="whitespace-nowrap text-lg font-bold tabular-nums">{formatTime(b.time, i18n.language)}</p>
          <p className="text-xs text-muted">{duration(b.durationMinutes)}</p>
        </div>
        <div className="min-w-0 flex-1">
          <p dir="auto" className="font-semibold">{b.serviceName}</p>
          <p className="mt-0.5 text-sm">
            <span dir="auto">{b.customerName}</span> ·{" "}
            <a dir="ltr" href={`tel:${b.customerPhone}`} className="text-brand-700 hover:underline dark:text-brand-300">{b.customerPhone}</a>
          </p>
          {b.notes && <p dir="auto" className="mt-1 text-sm text-muted">“{b.notes}”</p>}
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            <span dir="ltr" className="rounded-md bg-surface-2 px-2 py-0.5 font-mono font-semibold">{b.code}</span>
            <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-sky-700 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-300">
              <IconBot width={12} height={12} /> {t(`bookings.channel.${b.channel}`)}
            </span>
            {b.status === "cancelled" && (
              <span className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-0.5 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                <IconClock width={12} height={12} /> {t(`bookings.cancelledBy.${b.cancelledBy ?? "staff"}`)}
              </span>
            )}
          </div>
        </div>
        {canCancel && (
          <div className="flex shrink-0 flex-col items-end gap-2">
            {confirming ? (
              <div className="flex gap-1">
                <button type="button" disabled={cancel.isPending} onClick={() => cancel.mutate(b.id, { onSettled: () => setConfirming(false) })} className={buttonClass("primary", "bg-red-600 px-3 py-1.5 text-xs hover:bg-red-700")}>
                  {t("bookings.confirmCancel")}
                </button>
                <button type="button" onClick={() => setConfirming(false)} className={buttonClass("ghost", "px-3 py-1.5 text-xs")}>
                  {t("bookings.keep")}
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirming(true)} className={buttonClass("secondary", "px-3 py-1.5 text-xs")}>
                {t("bookings.cancel")}
              </button>
            )}
            <ErrorBox>{apiErrors.message(cancel.error)}</ErrorBox>
          </div>
        )}
      </Card>
    </li>
  );
}
