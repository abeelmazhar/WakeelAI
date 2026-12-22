"use client";
/**
 * Day 17: an invoice link in a reply ("…/api/i/<token>") becomes a button that
 * opens the PDF, in the test chat and the Inbox. Only links on the dashboard's
 * OWN address: any other URL the model writes stays plain text (a link from a
 * document or a customer could be phishing).
 */
import { Fragment, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { splitInvoiceLinks } from "@wakeel/shared/links";
import { IconReceipt } from "../icons";

function InvoiceButton({ href }: { href: string }) {
  const { t } = useTranslation();
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="my-1 inline-flex items-center gap-1.5 rounded-lg bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:underline dark:bg-brand-950 dark:text-brand-200">
      <IconReceipt width={14} height={14} /> {t("agent.openInvoice")}
    </a>
  );
}

/** Splits out invoice links; every other piece of text goes through `render` (citations…). */
export function withInvoiceLinks(text: string, render: (text: string) => ReactNode): ReactNode[] {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return splitInvoiceLinks(text, origin).map((p, i) => (p.href ? <InvoiceButton key={i} href={p.href} /> : <Fragment key={i}>{render(p.text)}</Fragment>));
}
