"use client";
/**
 * Day 5: show API errors in the page's language.
 *
 * The API always answers in English, but every error also has a stable
 * `code` (invalid_credentials, email_taken…) and every field problem a
 * `rule` (too_small, invalid_email…). We translate THOSE, never the English
 * sentence: sentences change, codes don't.
 *
 *   const { message, fields } = useApiErrors();
 *   message(err)  → "البريد الإلكتروني أو كلمة المرور غير صحيحة"
 *   fields(err)   → { password: "يجب ألا يقل عن 8 أحرف" }
 */
import { useTranslation } from "react-i18next";
import { toFieldIssue, type FieldIssue } from "@wakeel/shared";
import type { ZodError } from "zod";
import { ApiError } from "@/lib/api";

export function useApiErrors() {
  const { t } = useTranslation();

  function message(err: unknown): string | null {
    if (!err) return null;
    if (!(err instanceof ApiError)) return t("errors.unknown_error");
    // Day 7: some errors carry values for the text, e.g. duplicate_document → { name }.
    const values = err.details && !Array.isArray(err.details) ? (err.details as Record<string, unknown>) : {};
    // Unknown code (added to the API later) → fall back to the API's English text.
    return t(`errors.${err.code}` as "errors.unknown_error", { ...values, defaultValue: err.message });
  }

  const issueText = (d: FieldIssue) => t(`validation.${d.rule ?? "invalid"}` as "validation.invalid", { ...d.params, defaultValue: d.message });

  /** Field errors from the API. Keys are paths like "weeklyHours.sun.shifts.0.to". */
  function fields(err: unknown): Record<string, string> {
    if (!(err instanceof ApiError) || !err.details) return {};
    return Object.fromEntries(err.details.map((d) => [d.field, issueText(d)]));
  }

  /**
   * Day 6: the SAME errors, but from checking the form in the browser with
   * the shared zod schema, before anything is sent.
   */
  function fromZod(error: ZodError | undefined): Record<string, string> {
    if (!error) return {};
    const out: Record<string, string> = {};
    for (const issue of error.issues) {
      const d = toFieldIssue(issue);
      out[d.field] ??= issueText(d); // first problem per field wins
    }
    return out;
  }

  /** The top error box: only when there are no field errors to show instead. */
  function topMessage(err: unknown): string | null {
    return Object.keys(fields(err)).length ? null : message(err);
  }

  return { message, fields, fromZod, topMessage };
}
