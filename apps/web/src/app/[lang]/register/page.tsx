"use client";
/**
 * Sign-up page: creates a NEW business and makes you its owner.
 * The API validates with the same zod schema (registerSchema in
 * @wakeel/shared). Each field error comes back with a `rule` (too_small,
 * invalid_email…) that we show in the page's language under the input.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { MeResponse } from "@wakeel/shared";
import { api } from "@/lib/api";
import { useApiErrors } from "@/i18n/useApiErrors";
import { useLocale } from "@/i18n/useLocale";
import { AuthShell } from "@/components/AuthShell";
import { Button, ErrorBox, Field } from "@/components/ui";

export default function RegisterPage() {
  const { t } = useTranslation();
  const { href } = useLocale();
  const errors = useApiErrors();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api<MeResponse>("/api/auth/register", {
        method: "POST",
        body: {
          businessName: form.get("businessName"),
          name: form.get("name"),
          email: form.get("email"),
          password: form.get("password"),
        },
      });
      router.push(href("/dashboard"));
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  const fields = errors.fields(error);
  return (
    <AuthShell
      title={t("auth.register.title")}
      subtitle={t("auth.register.subtitle")}
      footer={<>{t("auth.register.haveAccount")} <Link href={href("/login")} className="font-semibold text-brand-700 hover:underline dark:text-brand-400">{t("common.login")}</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {/* dir="auto": a business or person name can be Arabic or English; the browser picks the direction from the first letter. */}
        <Field label={t("auth.register.businessName")} name="businessName" dir="auto" placeholder={t("auth.register.businessPlaceholder")} required error={fields.businessName} />
        <Field label={t("auth.register.yourName")} name="name" dir="auto" placeholder={t("auth.register.namePlaceholder")} autoComplete="name" required error={fields.name} />
        <Field label={t("auth.workEmail")} name="email" type="email" dir="ltr" placeholder="you@clinic.sa" autoComplete="email" required error={fields.email} />
        <Field label={t("auth.password")} hint={t("auth.register.passwordHint")} name="password" type="password" dir="ltr" autoComplete="new-password" required error={fields.password} />
        <ErrorBox>{errors.topMessage(error)}</ErrorBox>
        <Button type="submit" busy={busy} className="w-full py-3">{t("auth.register.submit")}</Button>
      </form>
    </AuthShell>
  );
}
