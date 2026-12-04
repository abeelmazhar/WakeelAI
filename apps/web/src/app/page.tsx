import { ApiStatus } from "@/components/ApiStatus";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-4xl font-bold tracking-tight">Wakeel AI</h1>
      <p className="max-w-md text-lg text-zinc-600 dark:text-zinc-400">
        AI agents for your business: support, bookings and invoices in Arabic and English.
      </p>
      <ApiStatus />
    </main>
  );
}
