"use client";
/**
 * Login page. On success the API replies with Set-Cookie: wakeel_sid=…
 * (httpOnly). The browser stores it; we never touch it in JavaScript.
 * Then we just go to /dashboard.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { MeResponse } from "@wakeel/shared";
import { api, ApiError, fieldErrors } from "@/lib/api";
import { AuthShell, Button, ErrorBox, Field } from "@/components/ui";

export default function LoginPage() {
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
      router.push("/dashboard");
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  const fields = fieldErrors(error);
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to manage your AI agents and your team."
      footer={<>New to Wakeel? <Link href="/register" className="font-semibold text-brand-700 hover:underline dark:text-brand-400">Create a business account</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Email" name="email" type="email" placeholder="you@clinic.sa" autoComplete="email" required error={fields.email} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required error={fields.password} />
        <ErrorBox>{error instanceof ApiError && !Object.keys(fields).length ? error.message : null}</ErrorBox>
        <Button type="submit" busy={busy} className="w-full py-3">Log in</Button>
      </form>
    </AuthShell>
  );
}
