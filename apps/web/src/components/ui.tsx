/** Small shared form pieces so every form looks and behaves the same. */
import type { InputHTMLAttributes, ReactNode } from "react";

export function Field({ label, error, ...input }: { label: string; error?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">{label}</span>
      <input
        {...input}
        className={`w-full rounded-lg border px-3 py-2 outline-none focus:ring-2 focus:ring-teal-600 dark:bg-zinc-900 ${
          error ? "border-red-500" : "border-zinc-300 dark:border-zinc-700"
        }`}
      />
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

export function Button({ children, busy, ...props }: { busy?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      disabled={busy || props.disabled}
      className={`rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 ${props.className ?? ""}`}
    >
      {busy ? "Please wait…" : children}
    </button>
  );
}

export function ErrorBox({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{children}</p>;
}

export function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 p-6 shadow-sm dark:border-zinc-800">
        <p className="text-sm font-semibold text-teal-700">Wakeel AI</p>
        <h1 className="mt-1 text-2xl font-bold">{title}</h1>
        <p className="mb-5 mt-1 text-sm text-zinc-500">{subtitle}</p>
        {children}
      </div>
    </main>
  );
}
