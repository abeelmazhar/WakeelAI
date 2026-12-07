"use client";
/**
 * Sign-up page: creates a NEW business and makes you its owner.
 * The API validates with the same zod schema (registerSchema in
 * @wakeel/shared); its field errors are shown under each input.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { MeResponse } from "@wakeel/shared";
import { api, ApiError, fieldErrors } from "@/lib/api";
import { AuthShell, Button, ErrorBox, Field } from "@/components/ui";

export default function RegisterPage() {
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
      router.push("/dashboard");
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  const fields = fieldErrors(error);
  return (
    <AuthShell
      title="Create your business"
      subtitle="Free to start. You'll be the owner and can invite your team next."
      footer={<>Already have an account? <Link href="/login" className="font-semibold text-brand-700 hover:underline dark:text-brand-400">Log in</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Business name" name="businessName" placeholder="Al Noor Dental Clinic" required error={fields.businessName} />
        <Field label="Your name" name="name" placeholder="Sara Al-Qahtani" autoComplete="name" required error={fields.name} />
        <Field label="Work email" name="email" type="email" placeholder="you@clinic.sa" autoComplete="email" required error={fields.email} />
        <Field label="Password" hint="At least 8 characters." name="password" type="password" autoComplete="new-password" required error={fields.password} />
        <ErrorBox>{error instanceof ApiError && !Object.keys(fields).length ? error.message : null}</ErrorBox>
        <Button type="submit" busy={busy} className="w-full py-3">Create account</Button>
      </form>
    </AuthShell>
  );
}
