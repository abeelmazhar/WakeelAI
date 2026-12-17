"use client";
/**
 * Day 15: the services customers can book ("Teeth cleaning, 30 min, 150 SAR").
 * The agent offers only ACTIVE services, and checks free times with each
 * service's length. The same zod schema (serviceSchema) checks the form here
 * and on the API. Prices are typed in SAR and stored as whole halalas.
 */
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { MAX_SERVICES, SERVICE_MAX_MINUTES, SERVICE_MIN_MINUTES, SLOT_MINUTES, serviceSchema, type Service } from "@wakeel/shared";
import { useDeleteService, useSaveService } from "@/queries/bookings";
import { useApiErrors } from "@/i18n/useApiErrors";
import { IconCalendar, IconEdit, IconPlus, IconTrash } from "../icons";
import { Toggle } from "../settings/editors";
import { Button, buttonClass, Card, ErrorBox } from "../ui";
import { formatPrice, useDuration } from "./format";

const inputClass = "w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15";
const DURATIONS = Array.from({ length: (SERVICE_MAX_MINUTES - SERVICE_MIN_MINUTES) / SLOT_MINUTES + 1 }, (_, i) => SERVICE_MIN_MINUTES + i * SLOT_MINUTES);

/** "150" / "150.5" / "" → halalas (15000 / 15050 / null). NaN = not a price. */
function toHalalas(sar: string): number | null {
  const v = sar.trim().replace(",", ".");
  if (v === "") return null;
  return /^\d{1,6}(\.\d{1,2})?$/.test(v) ? Math.round(Number(v) * 100) : NaN;
}
const toSar = (h: number | null) => (h === null ? "" : String(h / 100));

function ServiceForm({ initial, onDone }: { initial?: Service; onDone?: () => void }) {
  const { t } = useTranslation();
  const apiErrors = useApiErrors();
  const duration = useDuration();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [minutes, setMinutes] = useState(initial?.durationMinutes ?? 30);
  const [price, setPrice] = useState(toSar(initial?.priceHalalas ?? null));
  const [active, setActive] = useState(initial?.active ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useSaveService();

  function submit(e: FormEvent) {
    e.preventDefault();
    const priceHalalas = toHalalas(price);
    if (Number.isNaN(priceHalalas)) return setErrors({ priceHalalas: t("validation.invalid") });
    const parsed = serviceSchema.safeParse({ name, description, durationMinutes: minutes, priceHalalas, active });
    if (!parsed.success) return setErrors(apiErrors.fromZod(parsed.error));
    setErrors({});
    save.mutate(
      { id: initial?.id, input: parsed.data },
      {
        onSuccess: () => {
          if (!initial) {
            setName("");
            setDescription("");
            setPrice("");
          }
          onDone?.();
        },
        onError: (err) => setErrors(apiErrors.fields(err)),
      },
    );
  }

  const field = (key: string) => (errors[key] ? "border-red-400" : "border-line");
  const err = (key: string) => errors[key] && <span className="mt-1 block text-xs text-red-600">{errors[key]}</span>;
  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_9rem_9rem]">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{t("bookings.services.name")}</span>
          <input dir="auto" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("bookings.services.namePh")} maxLength={80} className={`${inputClass} ${field("name")}`} />
          {err("name")}
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{t("bookings.services.duration")}</span>
          <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className={`${inputClass} ${field("durationMinutes")}`}>
            {DURATIONS.map((m) => (
              <option key={m} value={m}>{duration(m)}</option>
            ))}
          </select>
          {err("durationMinutes")}
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{t("bookings.services.price")}</span>
          <input dir="ltr" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={t("bookings.services.pricePh")} className={`${inputClass} rtl:text-right ${field("priceHalalas")}`} />
          {err("priceHalalas")}
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">{t("bookings.services.description")}</span>
        <input dir="auto" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t("bookings.services.descriptionPh")} maxLength={300} className={`${inputClass} ${field("description")}`} />
        {err("description")}
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-2 text-sm">
          <Toggle checked={active} onChange={setActive} label={t("bookings.services.active")} />
          {t("bookings.services.active")}
        </span>
        <span className="flex-1" />
        {initial && (
          <button type="button" onClick={onDone} className={buttonClass("ghost", "px-4 py-2 text-sm")}>
            {t("knowledge.faqs.cancel")}
          </button>
        )}
        <Button type="submit" busy={save.isPending} className="px-4 py-2 text-sm">
          {initial ? t("bookings.services.save") : <><IconPlus width={16} height={16} /> {t("bookings.services.add")}</>}
        </Button>
      </div>
      {apiErrors.topMessage(save.error) && <ErrorBox>{apiErrors.topMessage(save.error)}</ErrorBox>}
    </form>
  );
}

export function ServicesPanel({ services, canEdit }: { services: Service[]; canEdit: boolean }) {
  const { t, i18n } = useTranslation();
  const apiErrors = useApiErrors();
  const duration = useDuration();
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const remove = useDeleteService();

  return (
    <div className="space-y-4">
      {canEdit && services.length < MAX_SERVICES && (
        <Card className="p-5">
          <ServiceForm />
        </Card>
      )}
      <ErrorBox>{apiErrors.message(remove.error)}</ErrorBox>
      <p className="text-xs text-muted">{t("bookings.services.hint", { used: services.length, max: MAX_SERVICES })}</p>

      {services.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted">{t("bookings.services.empty")}</Card>
      ) : (
        <ul className="space-y-3">
          {services.map((s) => (
            <li key={s.id}>
              <Card className="p-4">
                {editing === s.id ? (
                  <ServiceForm initial={s} onDone={() => setEditing(null)} />
                ) : (
                  <div className="flex items-start gap-3">
                    <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg ${s.active ? "bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300" : "bg-surface-2 text-muted"}`}>
                      <IconCalendar width={17} height={17} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p dir="auto" className="font-semibold">
                        {s.name}
                        {!s.active && <span className="ms-2 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-muted">{t("bookings.services.inactive")}</span>}
                      </p>
                      <p className="mt-0.5 text-sm text-muted">
                        {duration(s.durationMinutes)} · {s.priceHalalas === null ? t("bookings.services.noPrice") : formatPrice(s.priceHalalas, i18n.language)}
                      </p>
                      {s.description && <p dir="auto" className="mt-1 text-sm text-muted">{s.description}</p>}
                    </div>
                    {canEdit && (
                      <div className="flex shrink-0 items-center gap-1">
                        {confirming === s.id ? (
                          <>
                            <button type="button" disabled={remove.isPending} onClick={() => remove.mutate(s.id, { onSettled: () => setConfirming(null) })} className={buttonClass("primary", "bg-red-600 px-3 py-1.5 text-xs hover:bg-red-700")}>
                              {t("bookings.services.confirmDelete")}
                            </button>
                            <button type="button" onClick={() => setConfirming(null)} className={buttonClass("ghost", "px-3 py-1.5 text-xs")}>
                              {t("knowledge.faqs.cancel")}
                            </button>
                          </>
                        ) : (
                          <>
                            <button type="button" onClick={() => setEditing(s.id)} title={t("knowledge.faqs.edit")} aria-label={t("knowledge.faqs.edit")} className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-ink">
                              <IconEdit width={16} height={16} />
                            </button>
                            <button type="button" onClick={() => setConfirming(s.id)} title={t("knowledge.faqs.delete")} aria-label={t("knowledge.faqs.delete")} className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950">
                              <IconTrash width={16} height={16} />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
