"use client";
/**
 * Day 13: "the agent checked your opening hours". Shown under a reply that
 * used a tool, in the test chat and the Inbox, so the owner knows the answer
 * came from their settings and not from a document.
 * Day 15: also "checked free times", "booked an appointment", "cancelled a booking".
 * Day 17: "issued an invoice", "saved a lead".
 */
import { useTranslation } from "react-i18next";
import { IconCalendar, IconCheck, IconClock, IconClose, IconHand, IconReceipt, IconUsers } from "../icons";

// Day 15: one icon per tool (unknown tools get the clock).
const ICON: Record<string, typeof IconClock> = { getBusinessHours: IconClock, checkAvailability: IconCalendar, createBooking: IconCheck, cancelBooking: IconClose, createInvoice: IconReceipt, saveLead: IconUsers, handOverToHuman: IconHand };

export function ToolChips({ tools }: { tools?: string[] }) {
  const { t } = useTranslation();
  const unique = [...new Set(tools ?? [])];
  if (!unique.length) return null;
  return (
    <div className="flex max-w-[85%] flex-wrap gap-1.5">
      {unique.map((name) => {
        const Icon = ICON[name] ?? IconClock;
        return (
        <span key={name} className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-xs text-sky-700 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-300">
          <Icon width={12} height={12} />
          {t(`tools.${name}` as "tools.getBusinessHours", { defaultValue: t("tools.other", { name }) })}
        </span>
        );
      })}
    </div>
  );
}
