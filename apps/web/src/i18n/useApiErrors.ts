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
import { ApiError } from "@/lib/api";

export function useApiErrors() {
  const { t } = useTranslation();

  function message(err: unknown): string | null {
    if (!err) return null;
    if (!(err instanceof ApiError)) return t("errors.unknown_error");
    // Unknown code (added to the API later) → fall back to the API's English text.
    return t(`errors.${err.code}` as "errors.unknown_error", { defaultValue: err.message });
  }

  function fields(err: unknown): Record<string, string> {
    if (!(err instanceof ApiError) || !err.details) return {};
    return Object.fromEntries(
      err.details.map((d) => [d.field, t(`validation.${d.rule ?? "invalid"}` as "validation.invalid", { ...d.params, defaultValue: d.message })]),
    );
  }

  /** The top error box: only when there are no field errors to show instead. */
  function topMessage(err: unknown): string | null {
    return Object.keys(fields(err)).length ? null : message(err);
  }

  return { message, fields, topMessage };
}
