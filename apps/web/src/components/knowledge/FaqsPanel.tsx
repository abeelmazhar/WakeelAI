"use client";
/**
 * Day 7: manual FAQs. Short question/answer pairs for what customers ask most.
 * The same zod schema (faqSchema in @wakeel/shared) checks the form here and
 * on the API. useSaveFaq / useDeleteFaq update the cached list themselves.
 */
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { faqSchema, MAX_FAQS, type Faq } from "@wakeel/shared";
import { useDeleteFaq, useSaveFaq } from "@/queries/knowledge";
import { useApiErrors } from "@/i18n/useApiErrors";
import { IconEdit, IconHelp, IconPlus, IconTrash } from "../icons";
import { Button, buttonClass, Card, ErrorBox } from "../ui";
import { IndexBadge } from "./SearchBanner";

const inputClass = "w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15";

/** The add/edit form, used for a new FAQ and for editing one in place. */
function FaqForm({ initial, onSaved, onCancel }: { initial?: Faq; onSaved?: () => void; onCancel?: () => void }) {
  const { t } = useTranslation();
  const apiErrors = useApiErrors();
  const [question, setQuestion] = useState(initial?.question ?? "");
  const [answer, setAnswer] = useState(initial?.answer ?? "");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const save = useSaveFaq();

  function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = faqSchema.safeParse({ question, answer });
    if (!parsed.success) return setFieldErrors(apiErrors.fromZod(parsed.error));
    setFieldErrors({});
    save.mutate(
      { id: initial?.id, input: parsed.data },
      {
        onSuccess: () => {
          if (!initial) {
            setQuestion("");
            setAnswer("");
          }
          onSaved?.();
        },
        onError: (err) => setFieldErrors(apiErrors.fields(err)),
      },
    );
  }

  const error = apiErrors.topMessage(save.error);
  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <label className="block">
        <span className="mb-1 block text-sm font-medium">{t("knowledge.faqs.question")}</span>
        <input dir="auto" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={t("knowledge.faqs.questionPh")} maxLength={300} className={`${inputClass} ${fieldErrors.question ? "border-red-400" : "border-line"}`} />
        {fieldErrors.question && <span className="mt-1 block text-xs text-red-600">{fieldErrors.question}</span>}
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">{t("knowledge.faqs.answer")}</span>
        <textarea dir="auto" rows={3} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder={t("knowledge.faqs.answerPh")} maxLength={3000} className={`${inputClass} resize-y ${fieldErrors.answer ? "border-red-400" : "border-line"}`} />
        {fieldErrors.answer && <span className="mt-1 block text-xs text-red-600">{fieldErrors.answer}</span>}
      </label>
      {error && <ErrorBox>{error}</ErrorBox>}
      <div className="flex gap-2">
        <Button type="submit" busy={save.isPending} className="px-4 py-2 text-sm">
          {initial ? t("knowledge.faqs.save") : <><IconPlus width={16} height={16} /> {t("knowledge.faqs.add")}</>}
        </Button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={buttonClass("ghost", "px-4 py-2 text-sm")}>
            {t("knowledge.faqs.cancel")}
          </button>
        )}
      </div>
    </form>
  );
}

export function FaqsPanel({ faqs, canEdit, searchEnabled }: { faqs: Faq[]; canEdit: boolean; searchEnabled: boolean }) {
  const { t } = useTranslation();
  const apiErrors = useApiErrors();
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const remove = useDeleteFaq();
  const error = apiErrors.message(remove.error);

  return (
    <div className="space-y-4">
      {canEdit && faqs.length < MAX_FAQS && (
        <Card className="p-5">
          <FaqForm />
        </Card>
      )}
      {error && <ErrorBox>{error}</ErrorBox>}
      <p className="text-xs text-muted">{t("knowledge.faqs.limit", { used: faqs.length, max: MAX_FAQS })}</p>

      {faqs.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted">{t("knowledge.faqs.empty")}</Card>
      ) : (
        <ul className="space-y-3">
          {faqs.map((f) => (
            <li key={f.id}>
              <Card className="p-4">
                {editing === f.id ? (
                  <FaqForm
                    initial={f}
                    onCancel={() => setEditing(null)}
                    onSaved={() => setEditing(null)}
                  />
                ) : (
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gold-100 text-gold-600 dark:bg-gold-400/10 dark:text-gold-300">
                      <IconHelp width={16} height={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p dir="auto" className="font-semibold">{f.question}</p>
                      <p dir="auto" className="mt-1 whitespace-pre-wrap text-sm text-muted">{f.answer}</p>
                      {searchEnabled && (
                        <div className="mt-2">
                          {/* Saving an FAQ again re-indexes it, so "Retry" = open the editor and save. */}
                          <IndexBadge index={f.index} faq onRetry={canEdit ? () => setEditing(f.id) : undefined} />
                        </div>
                      )}
                    </div>
                    {canEdit && (
                      <div className="flex shrink-0 items-center gap-1">
                        {confirming === f.id ? (
                          <>
                            <button
                              type="button"
                              disabled={remove.isPending}
                              onClick={() => remove.mutate(f.id, { onSettled: () => setConfirming(null) })}
                              className={buttonClass("primary", "bg-red-600 px-3 py-1.5 text-xs hover:bg-red-700")}
                            >
                              {t("knowledge.faqs.confirmDelete")}
                            </button>
                            <button type="button" onClick={() => setConfirming(null)} className={buttonClass("ghost", "px-3 py-1.5 text-xs")}>
                              {t("knowledge.faqs.cancel")}
                            </button>
                          </>
                        ) : (
                          <>
                            <button type="button" onClick={() => setEditing(f.id)} title={t("knowledge.faqs.edit")} aria-label={t("knowledge.faqs.edit")} className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-ink">
                              <IconEdit width={16} height={16} />
                            </button>
                            <button type="button" onClick={() => setConfirming(f.id)} title={t("knowledge.faqs.delete")} aria-label={t("knowledge.faqs.delete")} className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950">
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
