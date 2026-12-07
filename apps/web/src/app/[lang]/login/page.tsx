"use client";
/**
 * Login page. On success the API replies with Set-Cookie: wakeel_sid=…
 * (httpOnly). The browser stores it; we never touch it in JavaScript.
 * Then we go to the dashboard IN THE SAME LANGUAGE (/ar/login → /ar/dashboard).
 *
 * Day 5: every text comes from t("…") and API errors are translated by code.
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

export default function LoginPage() {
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
      await api<MeResponse>("/api/auth/login", {
        method: "POST",
        body: { email: form.get("email"), password: form.get("password") },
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
      title={t("auth.login.title")}
      subtitle={t("auth.login.subtitle")}
      footer={<>{t("auth.login.newHere")} <Link href={href("/register")} className="font-semibold text-brand-700 hover:underline dark:text-brand-400">{t("auth.login.createAccount")}</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label={t("auth.email")} name="email" type="email" dir="ltr" placeholder="you@clinic.sa" autoComplete="email" required error={fields.email} />
        <Field label={t("auth.password")} name="password" type="password" dir="ltr" autoComplete="current-password" required error={fields.password} />
        <ErrorBox>{errors.topMessage(error)}</ErrorBox>
        <Button type="submit" busy={busy} className="w-full py-3">{t("auth.login.submit")}</Button>
      </form>
    </AuthShell>
  );
}
