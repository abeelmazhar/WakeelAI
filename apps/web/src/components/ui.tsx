/**
 * Shared UI pieces so every screen looks and behaves the same.
 * Colours come from the tokens in globals.css (brand, gold, surface, ink…).
 */
import Link from "next/link";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { IconBot, IconCheck, IconGlobe, IconShield } from "./icons";

// ── Brand ─────────────────────────────────────────────────────

export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <defs>
        <linearGradient id="wk-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#12b28c" />
          <stop offset="1" stopColor="#05735f" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#wk-g)" />
      <path d="M10 13l4.2 14 5.8-10.5L25.8 27 30 13" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="30.5" cy="9.5" r="2.6" fill="#f0c977" />
    </svg>
  );
}

export function Logo({ dark = false, href = "/" }: { dark?: boolean; href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5">
      <LogoMark />
      <span className={`text-lg font-bold tracking-tight ${dark ? "text-white" : "text-ink"}`}>
        Wakeel <span className="text-gold-400">AI</span>
      </span>
      <span className={`[font-family:var(--font-arabic)] text-sm ${dark ? "text-brand-300" : "text-brand-600"}`} lang="ar">وكيل</span>
    </Link>
  );
}

// ── Form controls ─────────────────────────────────────────────

const inputBase =
  "w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15";

export function Field({ label, error, hint, ...input }: { label: string; error?: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-ink">{label}</span>
      <input {...input} className={`${inputBase} ${error ? "border-red-400" : "border-line"}`} />
      {error ? <span className="mt-1.5 block text-xs text-red-600">{error}</span> : hint && <span className="mt-1.5 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Select({ label, children, ...props }: { label: string; children: ReactNode } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-ink">{label}</span>
      <select {...props} className={`${inputBase} border-line`}>{children}</select>
    </label>
  );
}

type Variant = "primary" | "secondary" | "ghost" | "gold";
const variants: Record<Variant, string> = {
  primary: "bg-brand-600 text-white shadow-sm shadow-brand-900/20 hover:bg-brand-700",
  secondary: "border border-line bg-surface text-ink hover:bg-surface-2",
  ghost: "text-muted hover:bg-surface-2 hover:text-ink",
  gold: "bg-gold-400 text-[#2a1d05] shadow-sm shadow-gold-600/30 hover:bg-gold-300",
};

export function buttonClass(variant: Variant = "primary", extra = "") {
  return `inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition active:scale-[.98] disabled:pointer-events-none disabled:opacity-60 ${variants[variant]} ${extra}`;
}

export function Button({ children, busy, variant = "primary", className = "", ...props }: { busy?: boolean; variant?: Variant } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...props} disabled={busy || props.disabled} className={buttonClass(variant, className)}>
      {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />}
      {busy ? "Please wait…" : children}
    </button>
  );
}

// ── Feedback ──────────────────────────────────────────────────

export function ErrorBox({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">{children}</p>;
}

export function SuccessBox({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p className="flex items-start gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-sm text-brand-800 dark:border-brand-800 dark:bg-brand-950/60 dark:text-brand-200">
      <IconCheck className="mt-0.5 shrink-0" width={16} height={16} />
      {children}
    </p>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgba(16,32,28,.04),0_8px_24px_-12px_rgba(16,32,28,.08)] ${className}`}>{children}</section>;
}

// ── Auth pages layout: brand panel + form ─────────────────────

const points = [
  { icon: IconGlobe, title: "Arabic & English", text: "Answers customers in their language, from your own documents." },
  { icon: IconBot, title: "Agents that act", text: "Books appointments, creates VAT invoices, captures leads." },
  { icon: IconShield, title: "Private by design", text: "Each business's data is fully isolated from every other." },
];

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <main className="grid flex-1 lg:grid-cols-[1.05fr_1fr]">
      <aside className="bg-star-pattern relative hidden flex-col justify-between overflow-hidden p-12 text-white lg:flex">
        <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-brand-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 right-0 h-96 w-96 rounded-full bg-gold-400/15 blur-3xl" />
        <div className="relative"><Logo dark /></div>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-bold leading-tight tracking-tight">
            Your business, answering <span className="text-gold-300">24/7</span>.
          </h2>
          <ul className="mt-8 space-y-5">
            {points.map(({ icon: I, title: t, text }) => (
              <li key={t} className="flex gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-brand-300 ring-1 ring-white/10"><I /></span>
                <div>
                  <p className="font-semibold">{t}</p>
                  <p className="text-sm text-white/65">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/45">© Wakeel AI · Built for businesses in Saudi Arabia and the Gulf</p>
      </aside>

      <div className="bg-aurora flex items-center justify-center p-6 sm:p-10">
        <div className="animate-rise w-full max-w-sm">
          <div className="mb-8 lg:hidden"><Logo /></div>
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mb-7 mt-2 text-sm text-muted">{subtitle}</p>
          {children}
          <p className="mt-6 text-center text-sm text-muted">{footer}</p>
        </div>
      </div>
    </main>
  );
}
