import Link from "next/link";
import { ApiStatus } from "@/components/ApiStatus";
import { IconCalendar, IconChat, IconHand, IconReceipt, IconSparkle } from "@/components/icons";
import { buttonClass, Logo } from "@/components/ui";

const features = [
  { icon: IconChat, title: "Answers from your documents", text: "Upload your price list, FAQs and policies. The agent answers in Arabic or English, with sources." },
  { icon: IconCalendar, title: "Books appointments", text: "Checks your hours and free slots, then books, reschedules or cancels." },
  { icon: IconReceipt, title: "VAT-ready invoices", text: "Creates a clear invoice PDF with 15% VAT, in seconds." },
  { icon: IconHand, title: "Human when it matters", text: "Hands the chat to your team when a customer needs a person." },
];

export default function Home() {
  return (
    <div className="bg-aurora relative flex flex-1 flex-col">
      <div className="bg-grid pointer-events-none absolute inset-0" />

      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link href="/login" className={buttonClass("ghost")}>Log in</Link>
          <Link href="/register" className={buttonClass("primary")}>Get started</Link>
        </nav>
      </header>

      <main className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col items-center px-6 pb-20 pt-14 text-center">
        <span className="animate-rise inline-flex items-center gap-2 rounded-full border border-gold-300/60 bg-gold-100/70 px-3.5 py-1 text-xs font-semibold text-gold-600 dark:bg-gold-400/10 dark:text-gold-300">
          <IconSparkle width={14} height={14} /> AI agents for businesses in Arabic &amp; English
        </span>

        <h1 className="animate-rise mt-6 max-w-3xl text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
          Your business,<br /> <span className="text-gradient">answering 24/7</span>
        </h1>
        <p className="animate-rise mt-5 max-w-xl text-lg text-muted">
          Wakeel gives your clinic, shop or salon an AI agent that answers customers, books appointments and creates
          invoices, and knows when to call a human.
        </p>

        <div className="animate-rise mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/register" className={buttonClass("primary", "px-6 py-3 text-base")}>Create a business account</Link>
          <Link href="/login" className={buttonClass("secondary", "px-6 py-3 text-base")}>Log in</Link>
        </div>

        <div className="mt-16 grid w-full gap-4 text-left sm:grid-cols-2 lg:grid-cols-4">
          {features.map(({ icon: I, title, text }) => (
            <div key={title} className="group rounded-2xl border border-line bg-surface/80 p-5 backdrop-blur transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg hover:shadow-brand-900/5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100 transition group-hover:bg-brand-600 group-hover:text-white dark:bg-brand-950 dark:text-brand-300 dark:ring-brand-900">
                <I />
              </span>
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
            </div>
          ))}
        </div>

        <div className="mt-14 w-full max-w-md">
          <ApiStatus />
        </div>
      </main>
    </div>
  );
}
