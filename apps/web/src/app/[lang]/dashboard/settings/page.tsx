"use client";
/**
 * Day 6: Dashboard → Settings (/{lang}/dashboard/settings).
 *
 * Flow:
 *   1. useBusiness() → GET /api/business, the full settings (defaults filled in for old businesses)
 *      While it loads, the page title shows and the form area is a skeleton.
 *   2. <SettingsForm> mounts once the data is there and copies it into its
 *      own state: ONE nested object (profile + weekly hours + special periods).
 *      The preview on the side recalculates on every change.
 *   3. Save: check with the SHARED zod schema in the browser first (instant
 *      errors, no request). If it's valid → PUT /api/business, where the API
 *      checks the same schema again (never trust the client). useSaveBusiness()
 *      puts the saved version in the cache, so the sidebar name updates too.
 *   4. The page shows what the API saved and returned (e.g. the phone
 *      "055…" comes back as "+96655…"). Reload the page: same data. That's
 *      the plan's "done when: settings save to MongoDB and reload correctly".
 *
 * Owners and managers can edit. Reviewers see the same page read-only (and
 * the API would answer 403 anyway).
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BUSINESS_TYPES,
  CITIES,
  DAYS,
  LANGUAGES,
  businessSettingsSchema,
  localDateParts,
  suggestSpecialPeriods,
  type BusinessProfile,
  type BusinessSettingsInput,
} from "@wakeel/shared";
import { useCanEdit, useMe } from "@/queries/auth";
import { useBusiness, useSaveBusiness } from "@/queries/business";
import { useApiErrors } from "@/i18n/useApiErrors";
import { useLocale } from "@/i18n/useLocale";
import { Button, ErrorBox, Field, Select, Skeleton, SuccessBox } from "@/components/ui";
import { IconCalendar, IconClock, IconMoon, IconSettings, IconShield, IconSparkle } from "@/components/icons";
import { HoursPreview } from "@/components/settings/HoursPreview";
import { LogoUploader } from "@/components/settings/LogoUploader";
import { FieldError, Section, SpecialPeriodsEditor, WeeklyHoursEditor, type Errors } from "@/components/settings/editors";

/** The editable part of what the API returns, as the form's state. */
function toForm(b: BusinessProfile): BusinessSettingsInput {
  return {
    name: b.name,
    type: b.type,
    city: b.city,
    cityOther: b.cityOther ?? "",
    phone: b.phone ?? "",
    vatNumber: b.vatNumber ?? "",
    defaultLanguage: b.defaultLanguage,
    weeklyHours: b.weeklyHours,
    specialPeriods: b.specialPeriods,
  };
}

/** Clean up before sending: drop fields that don't apply. */
function toPayload(f: BusinessSettingsInput): BusinessSettingsInput {
  return {
    ...f,
    cityOther: f.city === "other" ? f.cityOther : undefined,
    specialPeriods: f.specialPeriods.map((p) => ({ ...p, label: p.kind === "custom" ? p.label : undefined, shifts: p.closed ? [] : p.shifts })),
    weeklyHours: Object.fromEntries(DAYS.map((d) => [d, { ...f.weeklyHours[d], shifts: f.weeklyHours[d].open ? f.weeklyHours[d].shifts : [] }])) as BusinessSettingsInput["weeklyHours"],
  };
}

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10));

export default function SettingsPage() {
  const { t } = useTranslation();
  const { lang } = useLocale();
  const me = useMe();
  const canEdit = useCanEdit();
  const apiErrors = useApiErrors();
  const { data: profile, error } = useBusiness();

  const lastSaved = profile?.updatedAt
    ? new Intl.DateTimeFormat(lang === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: profile.timezone }).format(new Date(profile.updatedAt))
    : null;

  return (
    <main className="animate-rise flex-1 p-5 pb-28 sm:p-8 sm:pb-28 lg:p-10 lg:pb-28">
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight">{t("settings.title")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">{t("settings.subtitle")}</p>
        {profile ? lastSaved && <p className="mt-1 text-xs text-muted">{t("settings.lastSaved", { when: lastSaved })}</p> : !error && <Skeleton className="mt-2 h-3 w-48" />}
      </header>

      {me && !canEdit && (
        <div className="mb-6 flex items-center gap-2 rounded-xl border border-gold-300/60 bg-gold-100/60 px-4 py-3 text-sm text-gold-600 dark:bg-gold-400/10 dark:text-gold-300">
          <IconShield width={16} height={16} /> {t("settings.readOnly")}
        </div>
      )}

      {error ? <ErrorBox>{apiErrors.message(error)}</ErrorBox> : profile && me ? <SettingsForm profile={profile} canEdit={canEdit} /> : <SettingsSkeleton />}
    </main>
  );
}

/** The editable form. `profile` = the last SAVED version (from the cache). */
function SettingsForm({ profile, canEdit }: { profile: BusinessProfile; canEdit: boolean }) {
  const { t } = useTranslation();
  const apiErrors = useApiErrors();
  const saveBusiness = useSaveBusiness();

  const [form, setForm] = useState<BusinessSettingsInput>(() => toForm(profile)); // what you're editing
  const [errors, setErrors] = useState<Errors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // "Dirty" = the form differs from the last saved version.
  const dirty = useMemo(() => JSON.stringify(toPayload(form)) !== JSON.stringify(toPayload(toForm(profile))), [profile, form]);

  const update = (patch: Partial<BusinessSettingsInput>) => {
    setForm({ ...form, ...patch });
    setNotice(null);
  };

  function save() {
    setSaveError(null);
    setNotice(null);
    const payload = toPayload(form);
    // 1. Same schema as the API, run in the browser: instant feedback, no request.
    const check = businessSettingsSchema.safeParse(payload);
    if (!check.success) {
      setErrors(apiErrors.fromZod(check.error));
      setSaveError(t("settings.fixErrors"));
      return;
    }
    setErrors({});
    // 2. The API checks it again and stores it. We show exactly what it saved.
    saveBusiness.mutate(payload, {
      onSuccess: ({ business }) => {
        setForm(toForm(business));
        setNotice(t("settings.saved"));
      },
      onError: (err) => {
        setErrors(apiErrors.fields(err));
        setSaveError(apiErrors.topMessage(err) ?? t("settings.fixErrors"));
      },
    });
  }

  function addSuggestions() {
    const today = localDateParts(new Date()).date;
    const existing = form.specialPeriods;
    // Skip suggestions that overlap a period you already have.
    const fresh = suggestSpecialPeriods(today).filter((s) => !existing.some((p) => p.startDate <= s.endDate && s.startDate <= p.endDate));
    if (fresh.length === 0) return setNotice(t("settings.special.nothingNew"));
    update({ specialPeriods: [...existing, ...fresh.map((s) => ({ ...s, id: newId() }))].sort((a, b) => a.startDate.localeCompare(b.startDate)) });
    setNotice(t("settings.special.suggested", { count: fresh.length }));
  }

  return (
    <>
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        {/* <fieldset disabled> disables every input inside it at once: the read-only mode for reviewers. */}
        <fieldset disabled={!canEdit} className="min-w-0 space-y-6">
          <Section icon={<IconSettings />} title={t("settings.profile.title")} subtitle={t("settings.profile.subtitle")}>
            <LogoUploader logoUrl={profile.logoUrl} name={form.name} disabled={!canEdit} />
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <Field label={t("settings.profile.name")} dir="auto" value={form.name} onChange={(e) => update({ name: e.target.value })} error={errors.name} />
              <Select label={t("settings.profile.type")} value={form.type} onChange={(e) => update({ type: e.target.value as BusinessSettingsInput["type"] })}>
                {BUSINESS_TYPES.map((k) => <option key={k} value={k}>{t(`settings.types.${k}`)}</option>)}
              </Select>
              <Select label={t("settings.profile.city")} value={form.city} onChange={(e) => update({ city: e.target.value as BusinessSettingsInput["city"] })}>
                {CITIES.map((k) => <option key={k} value={k}>{t(`settings.cities.${k}`)}</option>)}
              </Select>
              {form.city === "other" && (
                <Field label={t("settings.profile.cityOther")} dir="auto" value={form.cityOther ?? ""} onChange={(e) => update({ cityOther: e.target.value })} error={errors.cityOther} />
              )}
              <Field
                label={t("settings.profile.phone")}
                type="tel"
                dir="ltr"
                placeholder="05XXXXXXXX"
                value={form.phone ?? ""}
                onChange={(e) => update({ phone: e.target.value })}
                hint={t("settings.profile.phoneHint")}
                error={errors.phone}
              />
              <Field
                label={t("settings.profile.vatNumber")}
                inputMode="numeric"
                dir="ltr"
                placeholder="3XXXXXXXXXXXXX3"
                value={form.vatNumber ?? ""}
                onChange={(e) => update({ vatNumber: e.target.value })}
                hint={t("settings.profile.vatNumberHint")}
                error={errors.vatNumber}
              />
            </div>

            <div className="mt-5">
              <p className="text-sm font-medium">{t("settings.profile.language")}</p>
              <p className="text-xs text-muted">{t("settings.profile.languageHint")}</p>
              <div className="mt-2 grid max-w-sm grid-cols-2 gap-2" role="radiogroup">
                {LANGUAGES.map((l) => (
                  <button
                    key={l}
                    type="button"
                    role="radio"
                    aria-checked={form.defaultLanguage === l}
                    onClick={() => update({ defaultLanguage: l })}
                    className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                      form.defaultLanguage === l ? "border-brand-500 bg-brand-50 text-brand-800 ring-4 ring-brand-500/10 dark:bg-brand-950 dark:text-brand-200" : "border-line bg-surface hover:bg-surface-2"
                    }`}
                  >
                    <span className={l === "ar" ? "[font-family:var(--font-arabic)]" : ""}>{l === "ar" ? "العربية" : "English"}</span>
                  </button>
                ))}
              </div>
            </div>
          </Section>

          <Section
            icon={<IconClock />}
            title={t("settings.hours.title")}
            subtitle={t("settings.hours.subtitle")}
            action={
              canEdit && (
                <button
                  type="button"
                  onClick={() => update({ weeklyHours: { ...form.weeklyHours, ...Object.fromEntries((["mon", "tue", "wed", "thu"] as const).map((d) => [d, structuredClone(form.weeklyHours.sun)])) } })}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-950"
                >
                  {t("settings.hours.copy")}
                </button>
              )
            }
          >
            <WeeklyHoursEditor value={form.weeklyHours} onChange={(weeklyHours) => update({ weeklyHours })} errors={errors} disabled={!canEdit} />
          </Section>

          <Section
            icon={<IconMoon />}
            title={t("settings.special.title")}
            subtitle={t("settings.special.subtitle")}
            action={
              canEdit && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={addSuggestions} className="inline-flex items-center gap-1.5 rounded-xl bg-gold-400 px-3 py-2 text-xs font-semibold text-[#2a1d05] hover:bg-gold-300">
                    <IconSparkle width={14} height={14} /> {t("settings.special.suggest")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const today = localDateParts(new Date()).date;
                      update({ specialPeriods: [...form.specialPeriods, { id: newId(), kind: "custom", label: "", startDate: today, endDate: today, closed: true, shifts: [] }] });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold hover:bg-surface-2"
                  >
                    <IconCalendar width={14} height={14} /> {t("settings.special.add")}
                  </button>
                </div>
              )
            }
          >
            {canEdit && <p className="mb-3 text-xs text-muted">{t("settings.special.suggestHint")}</p>}
            <SpecialPeriodsEditor value={form.specialPeriods} onChange={(specialPeriods) => update({ specialPeriods })} errors={errors} disabled={!canEdit} />
            <FieldError>{errors.specialPeriods}</FieldError>
          </Section>
        </fieldset>

        <aside className="xl:sticky xl:top-6 xl:self-start">
          <HoursPreview settings={form} />
        </aside>
      </div>

      {/* Save bar: stays at the bottom of the screen while you scroll. */}
      {canEdit && (dirty || notice || saveError) && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-5 py-3 backdrop-blur md:start-64">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              {saveError ? <ErrorBox>{saveError}</ErrorBox> : notice ? <SuccessBox>{notice}</SuccessBox> : <p className="text-sm font-medium">{t("settings.unsaved")}</p>}
            </div>
            {dirty && (
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={() => { setForm(toForm(profile)); setErrors({}); setSaveError(null); }}>
                  {t("settings.discard")}
                </Button>
                <Button type="button" busy={saveBusiness.isPending} onClick={save}>{t("settings.save")}</Button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/** The shape of the form (two sections + the preview on the side) while the settings load. */
function SettingsSkeleton() {
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_360px]" aria-busy>
      <div className="space-y-6">
        {[0, 1].map((i) => (
          <div key={i} className="space-y-4 rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-xl" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-64" />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[0, 1, 2, 3].map((j) => <Skeleton key={j} className="h-11 rounded-xl" />)}
            </div>
          </div>
        ))}
      </div>
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  );
}
