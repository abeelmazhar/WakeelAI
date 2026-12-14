"use client";
/**
 * Day 12: Dashboard → Inbox (/{lang}/dashboard/inbox).
 * The conversations visitors had with the agent on the business's website.
 * Any role can read them. The page itself is in components/inbox/Inbox.tsx.
 */
import { useTranslation } from "react-i18next";
import { Inbox } from "@/components/inbox/Inbox";

export default function InboxPage() {
  const { t } = useTranslation();
  return (
    <main className="animate-rise flex-1 p-5 sm:p-8 lg:p-10">
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight">{t("inbox.title")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">{t("inbox.subtitle")}</p>
      </header>
      <Inbox />
    </main>
  );
}
