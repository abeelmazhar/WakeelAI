"use client";
/**
 * Day 14: the AGENT BUILDER form (Agents page).
 *
 *   Identity      name + avatar (what customers see in the chat)
 *   How it talks  tone + reply language
 *   Instructions  the owner's own words, added to the system prompt
 *   Tools         on/off switches (a switched-off tool isn't offered to the model)
 *
 * Same pattern as Settings and Widget: the form copies the saved settings into
 * its own state, checks them with the SAME zod schema the API uses, and saves
 * the whole object. The server rebuilds the prompt from these settings for
 * every answer, so the test chat next to this form uses them at once.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import Link from "next/link";
import {
  AGENT_AVATARS,
  AGENT_INSTRUCTIONS_MAX,
  AGENT_NAME_MAX,
  AGENT_REPLY_LANGUAGES,
  AGENT_TONES,
  AGENT_TOOLS,
  agentSettingsSchema,
  type AgentSettings,
} from "@wakeel/shared";
import { useApiErrors } from "@/i18n/useApiErrors";
import { useLocale } from "@/i18n/useLocale";
import { useSaveAgentSettings } from "@/queries/agent";
import { Button, ErrorBox, Field, SuccessBox } from "../ui";
import { IconBook, IconCalendar, IconChat, IconCheck, IconClock, IconClose, IconEdit, IconHand, IconReceipt, IconSparkle, IconUsers } from "../icons";
import { Section, Toggle, type Errors } from "../settings/editors";
import { AgentAvatar } from "./AgentAvatar";

const TOOL_ICON = { getBusinessHours: IconClock, checkAvailability: IconCalendar, createBooking: IconCheck, cancelBooking: IconClose, createInvoice: IconReceipt, saveLead: IconUsers, handOverToHuman: IconHand } as const;

/** Only the fields the form edits (the response also has updatedAt). */
const pick = (s: AgentSettings): AgentSettings => ({ name: s.name, avatar: s.avatar, tone: s.tone, language: s.language, instructions: s.instructions, tools: s.tools });

export function AgentBuilder({ saved, logoUrl, canEdit }: { saved: AgentSettings; logoUrl: string | null; canEdit: boolean }) {
  const { t } = useTranslation();
  const { href } = useLocale();
  const apiErrors = useApiErrors();
  const save = useSaveAgentSettings();
  const [form, setForm] = useState<AgentSettings>(() => pick(saved));
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<string | null>(null);

  const set = <K extends keyof AgentSettings>(key: K, value: AgentSettings[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setNotice(null);
  };
  const dirty = JSON.stringify(form) !== JSON.stringify(pick(saved));

  function submit() {
    const check = agentSettingsSchema.safeParse(form);
    if (!check.success) return setErrors(apiErrors.fromZod(check.error));
    setErrors({});
    save.mutate(check.data, {
      onSuccess: ({ agent }) => {
        setForm(pick(agent));
        setNotice(t("agent.builder.saved"));
      },
      onError: (err) => setErrors(apiErrors.fields(err)),
    });
  }

  const choice = (on: boolean) =>
    `rounded-xl border px-3 py-2.5 text-start text-sm transition disabled:cursor-not-allowed ${on ? "border-brand-500 bg-brand-50 ring-2 ring-brand-500/20 dark:bg-brand-950" : "border-line hover:border-brand-300"}`;

  return (
    <fieldset disabled={!canEdit} className="min-w-0 space-y-6">
      <Section icon={<IconChat />} title={t("agent.builder.identityTitle")} subtitle={t("agent.builder.identityHint")}>
        <div className="space-y-5">
          <Field label={t("agent.builder.name")} dir="auto" maxLength={AGENT_NAME_MAX} value={form.name} placeholder={t("agent.builder.namePh")} onChange={(e) => set("name", e.target.value)} error={errors.name} />
          <div>
            <p className="mb-2 text-sm font-medium">{t("agent.builder.avatar")}</p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {AGENT_AVATARS.map((a) => (
                <button key={a} type="button" onClick={() => set("avatar", a)} aria-pressed={form.avatar === a} className={`${choice(form.avatar === a)} flex flex-col items-center gap-1.5`}>
                  <AgentAvatar avatar={a} name={form.name || "?"} logoUrl={logoUrl} size={36} />
                  <span className="text-xs text-muted">{t(`agent.builder.avatars.${a}`)}</span>
                </button>
              ))}
            </div>
            {form.avatar === "logo" && !logoUrl && (
              <p className="mt-2 text-xs text-muted">
                {t("agent.builder.noLogo")}{" "}
                <Link href={href("/dashboard/settings")} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">{t("nav.settings")}</Link>
              </p>
            )}
          </div>
        </div>
      </Section>

      <Section icon={<IconSparkle />} title={t("agent.builder.styleTitle")} subtitle={t("agent.builder.styleHint")}>
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-sm font-medium">{t("agent.builder.tone")}</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {AGENT_TONES.map((tone) => (
                <button key={tone} type="button" onClick={() => set("tone", tone)} aria-pressed={form.tone === tone} className={choice(form.tone === tone)}>
                  <span className="block font-semibold">{t(`agent.builder.tones.${tone}.title`)}</span>
                  <span className="mt-0.5 block text-xs text-muted">{t(`agent.builder.tones.${tone}.desc`)}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">{t("agent.builder.language")}</p>
            <div className="flex flex-wrap gap-2">
              {AGENT_REPLY_LANGUAGES.map((l) => (
                <button key={l} type="button" onClick={() => set("language", l)} aria-pressed={form.language === l} className={choice(form.language === l)}>
                  {t(`agent.builder.languages.${l}`)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Section>

      <Section icon={<IconEdit />} title={t("agent.builder.instructionsTitle")} subtitle={t("agent.builder.instructionsHint")}>
        <textarea
          dir="auto"
          rows={5}
          maxLength={AGENT_INSTRUCTIONS_MAX}
          value={form.instructions}
          onChange={(e) => set("instructions", e.target.value)}
          placeholder={t("agent.builder.instructionsPh")}
          aria-label={t("agent.builder.instructionsTitle")}
          className={`w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm leading-6 outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 ${errors.instructions ? "border-red-400" : "border-line"}`}
        />
        <div className="mt-1.5 flex items-center justify-between gap-3 text-xs text-muted">
          <span className="text-red-600">{errors.instructions}</span>
          <span dir="ltr">{form.instructions.length} / {AGENT_INSTRUCTIONS_MAX}</span>
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
          <IconBook width={14} height={14} /> {t("agent.builder.knowledgeHint")}{" "}
          <Link href={href("/dashboard/knowledge")} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">{t("agent.knowledgeLink")}</Link>
        </p>
      </Section>

      <Section icon={<IconClock />} title={t("agent.builder.toolsTitle")} subtitle={t("agent.builder.toolsHint")}>
        <ul className="divide-y divide-line">
          {AGENT_TOOLS.map((tool) => {
            const Icon = TOOL_ICON[tool];
            return (
              <li key={tool} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                  <Icon width={17} height={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{t(`agent.builder.toolInfo.${tool}.title`)}</span>
                  <span className="block text-xs text-muted">{t(`agent.builder.toolInfo.${tool}.desc`)}</span>
                </span>
                <Toggle checked={form.tools[tool]} onChange={(v) => set("tools", { ...form.tools, [tool]: v })} label={t(`agent.builder.toolInfo.${tool}.title`)} disabled={!canEdit} />
              </li>
            );
          })}
        </ul>
      </Section>

      {canEdit && (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" busy={save.isPending} disabled={!dirty} onClick={submit}>{t("agent.builder.save")}</Button>
          <div className="min-w-0 flex-1">
            {dirty && !save.isPending && <p className="text-sm text-gold-600 dark:text-gold-300">{t("agent.builder.unsaved")}</p>}
            <SuccessBox>{dirty ? null : notice}</SuccessBox>
            <ErrorBox>{apiErrors.topMessage(save.error)}</ErrorBox>
          </div>
        </div>
      )}
    </fieldset>
  );
}
