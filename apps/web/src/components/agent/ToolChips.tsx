"use client";
/**
 * Day 13: "the agent checked your opening hours". Shown under a reply that
 * used a tool, in the test chat and the Inbox, so the owner knows the answer
 * came from their settings and not from a document.
 */
import { useTranslation } from "react-i18next";
import { IconClock } from "../icons";

export function ToolChips({ tools }: { tools?: string[] }) {
  const { t } = useTranslation();
  const unique = [...new Set(tools ?? [])];
  if (!unique.length) return null;
  return (
    <div className="flex max-w-[85%] flex-wrap gap-1.5">
      {unique.map((name) => (
        <span key={name} className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-xs text-sky-700 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-300">
          <IconClock width={12} height={12} />
          {t(`tools.${name}` as "tools.getBusinessHours", { defaultValue: t("tools.other", { name }) })}
        </span>
      ))}
    </div>
  );
}
