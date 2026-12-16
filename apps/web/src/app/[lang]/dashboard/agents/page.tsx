"use client";
/**
 * Day 10 + 14: Dashboard → Agents (/{lang}/dashboard/agents).
 *
 * Day 10: the owner talks to their own support agent before customers do:
 * the same agent the website widget uses.
 * Day 14: the AGENT BUILDER next to that chat. Name, avatar, tone, reply
 * language, instructions and tools are saved per business; the server builds
 * the prompt from them for every answer, so "save" + a question in the test
 * chat shows the difference at once. Any role can test; owners and managers
 * can change the settings, reviewers see them read-only.
 */
import { useTranslation } from "react-i18next";
import { useApiErrors } from "@/i18n/useApiErrors";
import { useCanEdit, useMe } from "@/queries/auth";
import { useAgentSettings } from "@/queries/agent";
import { AgentBuilder } from "@/components/agent/AgentBuilder";
import { AgentChat } from "@/components/agent/AgentChat";
import { IconShield } from "@/components/icons";
import { ErrorBox, Skeleton } from "@/components/ui";

export default function AgentsPage() {
  const { t } = useTranslation();
  const me = useMe();
  const canEdit = useCanEdit();
  const apiErrors = useApiErrors();
  const { data: agent, error } = useAgentSettings();
  const logoUrl = me?.business.logoUrl ?? null;

  return (
    <main className="animate-rise flex-1 p-5 sm:p-8 lg:p-10">
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight">{t("agent.title")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">{t("agent.subtitle")}</p>
      </header>

      {me && !canEdit && (
        <p className="mb-6 flex items-center gap-2 rounded-xl bg-surface-2 px-4 py-3 text-sm text-muted">
          <IconShield width={16} height={16} /> {t("agent.builder.readOnly")}
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div className="min-w-0">
          {error ? (
            <ErrorBox>{apiErrors.message(error)}</ErrorBox>
          ) : agent && me ? (
            <AgentBuilder saved={agent} logoUrl={logoUrl} canEdit={canEdit} />
          ) : (
            <BuilderSkeleton />
          )}
        </div>

        <div className="min-w-0 space-y-2 xl:sticky xl:top-6 xl:self-start">
          <AgentChat agent={agent} logoUrl={logoUrl} />
          <p className="px-1 text-xs text-muted">{t("agent.builder.testNote")}</p>
        </div>
      </div>
    </main>
  );
}

function BuilderSkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      {[150, 170, 160, 110].map((h, i) => (
        <div key={i} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3 w-72 max-w-full" />
          <Skeleton className="rounded-xl" style={{ height: h - 60 }} />
        </div>
      ))}
    </div>
  );
}
