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
import { AuthCard, Button, ErrorBox, Field } from "@/components/ui";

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
    <AuthCard title="Create your business" subtitle="You'll be the owner. You can add your team after.">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Business name" name="businessName" placeholder="Al Noor Dental Clinic" required error={fields.businessName} />
        <Field label="Your name" name="name" autoComplete="name" required error={fields.name} />
        <Field label="Email" name="email" type="email" autoComplete="email" required error={fields.email} />
        <Field label="Password (8+ characters)" name="password" type="password" autoComplete="new-password" required error={fields.password} />
        <ErrorBox>{error instanceof ApiError && !Object.keys(fields).length ? error.message : null}</ErrorBox>
        <Button type="submit" busy={busy} className="w-full">Create account</Button>
      </form>
      <p className="mt-4 text-center text-sm text-zinc-500">
        Already have an account? <Link href="/login" className="font-medium text-teal-700 hover:underline">Log in</Link>
      </p>
    </AuthCard>
  );
}
