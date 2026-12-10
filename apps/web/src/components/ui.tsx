/**
 * Shared UI pieces so every screen looks and behaves the same.
 * Colours come from the tokens in globals.css (brand, gold, surface, ink…).
 *
 * Day 5 (RTL): no left/right anywhere. We use LOGICAL classes, which follow
 * the page direction: ms-* / me-* (margin start/end), ps-* / pe-*,
 * start-* / end-*, text-start. "start" = left in English, right in Arabic.
 *
 * This file has no hooks, so server components (the home page) can use it too.
 * Translated pieces live in client components (AuthShell, LanguageSwitcher…).
 */
import Link from "next/link";
import type { ButtonHTMLAttributes, CSSProperties, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { IconCheck } from "./icons";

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
      {/* The brand name stays Latin + left-to-right inside Arabic pages too. */}
      <span dir="ltr" className={`text-lg font-bold tracking-tight ${dark ? "text-white" : "text-ink"}`}>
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
      {/* Emails/passwords are typed left-to-right even in Arabic (dir="ltr"),
          but stay aligned to the right edge so the form still looks Arabic. */}
      <input {...input} className={`${inputBase} ${input.dir === "ltr" ? "rtl:text-right" : ""} ${error ? "border-red-400" : "border-line"}`} />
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
    <button {...props} aria-busy={busy} disabled={busy || props.disabled} className={buttonClass(variant, className)}>
      {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-e-transparent" aria-hidden />}
      {children}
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

// ── Loading ───────────────────────────────────────────────────

/**
 * A grey pulsing block in the shape of what is loading. Pages show the real
 * layout at once and only the parts waiting for the API are skeletons, so
 * nothing jumps when the data arrives.
 */
export function Skeleton({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden style={style} className={`block animate-pulse rounded-lg bg-surface-2 ${className}`} />;
}

/** A card-shaped list of skeleton rows (an icon and two lines each). */
export function SkeletonRows({ rows = 3, className = "" }: { rows?: number; className?: string }) {
  return (
    <ul className={`space-y-3 ${className}`} aria-busy>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4">
          <Skeleton className="h-11 w-11 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        </li>
      ))}
    </ul>
  );
}
