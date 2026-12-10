"use client";
/**
 * Day 10: Dashboard → Agents (/{lang}/dashboard/agents).
 *
 * The owner talks to their own support agent before customers do: the same
 * agent the website widget will use (Day 11). Any role can test it.
 */
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { AgentChat } from "@/components/agent/AgentChat";
import { IconBook } from "@/components/icons";
import { useLocale } from "@/i18n/useLocale";

export default function AgentsPage() {
  const { t } = useTranslation();
  const { href } = useLocale();

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-8">
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight">{t("agent.title")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">{t("agent.subtitle")}</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_260px]">
        <AgentChat />

        <aside className="h-fit rounded-2xl border border-line bg-surface p-5 text-sm shadow-sm">
          <h2 className="font-semibold">{t("agent.howTitle")}</h2>
          <ol className="mt-3 space-y-3 text-muted">
            {(["how1", "how2", "how3"] as const).map((k, i) => (
              <li key={k} className="flex gap-2.5">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-50 text-[11px] font-bold text-brand-700 dark:bg-brand-950 dark:text-brand-300">{i + 1}</span>
                <span>{t(`agent.${k}`)}</span>
              </li>
            ))}
          </ol>
          <Link href={href("/dashboard/knowledge")} className="mt-5 inline-flex items-center gap-2 font-semibold text-brand-700 hover:underline dark:text-brand-300">
            <IconBook width={16} height={16} /> {t("agent.knowledgeLink")}
          </Link>
        </aside>
      </div>
    </main>
  );
}
