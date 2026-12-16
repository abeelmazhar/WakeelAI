"use client";
/**
 * Day 11: Dashboard → Widget (/{lang}/dashboard/widget).
 *
 *  1. The ONE line a business pastes into its website (with its key), a copy
 *     button, and links to a plain test page with the widget on it.
 *  2. Look: colour and welcome messages, with a live preview.
 *  3. Allowed websites: only these can show the chat (empty = any).
 *  4. The key, and "make a new key" (owners) if it was misused.
 *
 * Same pattern as Settings: the page frame shows at once, a skeleton while
 * the settings load, then <WidgetForm> copies them into its own state.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toOrigin, widgetSettingsSchema, type WidgetSettings } from "@wakeel/shared";
import { useApiErrors } from "@/i18n/useApiErrors";
import { useCanEdit, useMe } from "@/queries/auth";
import { useSaveWidget, useWidgetSettings } from "@/queries/widget";
import { useAgentSettings } from "@/queries/agent";
import { Button, ErrorBox, Field, Skeleton, SuccessBox } from "@/components/ui";
import { IconCode, IconGlobe, IconShield, IconSparkle } from "@/components/icons";
import { Section, type Errors } from "@/components/settings/editors";
import { EmbedCode, KeyCard, WidgetPreview } from "@/components/widget/parts";

export default function WidgetPage() {
  const { t } = useTranslation();
  const me = useMe();
  const canEdit = useCanEdit();
  const apiErrors = useApiErrors();
  const { data: widget, error } = useWidgetSettings();

  return (
    <main className="animate-rise flex-1 p-5 sm:p-8 lg:p-10">
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight">{t("widget.title")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">{t("widget.subtitle")}</p>
      </header>

      {me && !canEdit && (
        <p className="mb-6 flex items-center gap-2 rounded-xl bg-surface-2 px-4 py-3 text-sm text-muted">
          <IconShield width={16} height={16} /> {t("widget.readOnly")}
        </p>
      )}

      {error ? (
        <ErrorBox>{apiErrors.message(error)}</ErrorBox>
      ) : widget && me ? (
        <WidgetForm widget={widget} businessName={me.business.name} logoUrl={me.business.logoUrl} canEdit={canEdit} isOwner={me.user.role === "owner"} />
      ) : (
        <WidgetSkeleton />
      )}
    </main>
  );
}

function WidgetForm({ widget, businessName, logoUrl, canEdit, isOwner }: { widget: WidgetSettings; businessName: string; logoUrl: string | null; canEdit: boolean; isOwner: boolean }) {
  const { t } = useTranslation();
  const apiErrors = useApiErrors();
  const save = useSaveWidget();
  const { data: agent } = useAgentSettings(); // Day 14: the preview header shows the agent
  const [color, setColor] = useState(widget.color);
  const [greeting, setGreeting] = useState(widget.greeting);
  const [sites, setSites] = useState(widget.allowedOrigins.join("\n"));
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<string | null>(null);

  const origins = sites.split("\n").map((s) => s.trim()).filter(Boolean);

  function submit() {
    setNotice(null);
    // Same schema as the API: instant errors, and "clinic.sa" is cleaned to "https://clinic.sa".
    const check = widgetSettingsSchema.safeParse({ color, greeting, allowedOrigins: origins });
    if (!check.success) return setErrors(apiErrors.fromZod(check.error));
    setErrors({});
    save.mutate(check.data, {
      onSuccess: ({ widget: saved }) => {
        setSites(saved.allowedOrigins.join("\n"));
        setNotice(t("widget.saved"));
      },
      onError: (err) => setErrors(apiErrors.fields(err)),
    });
  }

  // Which line has a bad website? zod reports "allowedOrigins.2".
  const siteError = Object.entries(errors).find(([k]) => k.startsWith("allowedOrigins"));

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-6">
        <Section icon={<IconCode />} title={t("widget.installTitle")} subtitle={t("widget.installHint")}>
          <EmbedCode widgetKey={widget.key} />
        </Section>

        <fieldset disabled={!canEdit} className="min-w-0 space-y-6">
          <Section icon={<IconSparkle />} title={t("widget.lookTitle")} subtitle={t("widget.lookHint")}>
            <div className="space-y-4">
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">{t("widget.color")}</span>
                <span className="flex items-center gap-3">
                  <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-14 cursor-pointer rounded-lg border border-line bg-surface p-1" />
                  <code dir="ltr" className="rounded-lg bg-surface-2 px-2 py-1 text-xs">{color}</code>
                  {["#069073", "#0b5cad", "#7a3fc2", "#c2410c", "#0f172a"].map((c) => (
                    <button key={c} type="button" onClick={() => setColor(c)} aria-label={c} className={`h-7 w-7 rounded-full ring-offset-2 ring-offset-surface ${color === c ? "ring-2 ring-ink" : ""}`} style={{ background: c }} />
                  ))}
                </span>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("widget.greetingEn")} dir="ltr" maxLength={200} value={greeting.en} placeholder={t("widget.greetingPh")} onChange={(e) => setGreeting({ ...greeting, en: e.target.value })} error={errors["greeting.en"]} />
                <Field label={t("widget.greetingAr")} dir="rtl" maxLength={200} value={greeting.ar} placeholder={t("widget.greetingPh")} onChange={(e) => setGreeting({ ...greeting, ar: e.target.value })} error={errors["greeting.ar"]} />
              </div>
            </div>
          </Section>

          <Section icon={<IconGlobe />} title={t("widget.sitesTitle")} subtitle={t("widget.sitesHint")}>
            <textarea
              dir="ltr"
              rows={3}
              value={sites}
              onChange={(e) => setSites(e.target.value)}
              placeholder={"https://clinic.sa\nhttps://www.clinic.sa"}
              className={`w-full rounded-xl border bg-surface px-3.5 py-2.5 font-mono text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 rtl:text-right ${siteError ? "border-red-400" : "border-line"}`}
            />
            {siteError ? (
              <p className="mt-1.5 text-xs text-red-600">
                <bdi dir="ltr">{origins[Number(siteError[0].split(".")[1])] ?? ""}</bdi> {siteError[1]}
              </p>
            ) : (
              origins.length === 0 && <p className="mt-1.5 text-xs text-muted">{t("widget.sitesAny")}</p>
            )}
            {/* Show what each line will become: "clinic.sa" → "https://clinic.sa". */}
            {origins.some((o) => toOrigin(o) && toOrigin(o) !== o) && (
              <ul dir="ltr" className="mt-2 space-y-0.5 text-xs text-muted rtl:text-right">
                {origins.map((o) => toOrigin(o) && toOrigin(o) !== o && <li key={o}>{o} → {toOrigin(o)}</li>)}
              </ul>
            )}
          </Section>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" busy={save.isPending} onClick={submit}>{t("widget.save")}</Button>
              <div className="min-w-0 flex-1">
                <SuccessBox>{notice}</SuccessBox>
                <ErrorBox>{apiErrors.topMessage(save.error)}</ErrorBox>
              </div>
            </div>
          )}
        </fieldset>
      </div>

      <aside className="space-y-6 xl:sticky xl:top-6 xl:self-start">
        <WidgetPreview color={color} name={businessName} logoUrl={logoUrl} greeting={greeting} agent={agent} />
        <KeyCard widgetKey={widget.key} isOwner={isOwner} />
      </aside>
    </div>
  );
}

function WidgetSkeleton() {
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]" aria-busy>
      <div className="space-y-6">
        {[120, 200, 140].map((h, i) => (
          <div key={i} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-3 w-80 max-w-full" />
            <Skeleton className="rounded-xl" style={{ height: h - 60 }} />
          </div>
        ))}
      </div>
      <Skeleton className="h-96 rounded-2xl" />
    </div>
  );
}
