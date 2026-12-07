import Link from "next/link";
import { ApiStatus } from "@/components/ApiStatus";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-4xl font-bold tracking-tight">Wakeel AI</h1>
      <p className="max-w-md text-lg text-zinc-600 dark:text-zinc-400">
        AI agents for your business: support, bookings and invoices in Arabic and English.
      </p>
      <div className="flex gap-3">
        <Link href="/register" className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800">
          Create a business account
        </Link>
        <Link href="/login" className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-semibold hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900">
          Log in
        </Link>
      </div>
      <ApiStatus />
    </main>
  );
}
