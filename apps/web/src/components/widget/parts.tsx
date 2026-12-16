"use client";
/**
 * Day 11: pieces of the dashboard's Widget page.
 *   EmbedCode      the one line to paste + copy button + test page links
 *   WidgetPreview  a still picture of the widget in the chosen colour
 *   KeyCard        the public key and "make a new key" (owners)
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useApiErrors } from "@/i18n/useApiErrors";
import { useNewWidgetKey } from "@/queries/widget";
import { IconCheck, IconCopy, IconEye, IconRefresh } from "../icons";
import { buttonClass, Card, ErrorBox, SuccessBox } from "../ui";
import { AgentAvatar } from "../agent/AgentAvatar";
import type { AgentAvatar as Avatar } from "@wakeel/shared";

export function EmbedCode({ widgetKey }: { widgetKey: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  // The widget is served by THIS dashboard (public/widget.js), so the line uses our own address.
  const origin = window.location.origin;
  const code = `<script src="${origin}/widget.js" data-key="${widgetKey}" defer></script>`;
  const test = `/widget-test.html?key=${encodeURIComponent(widgetKey)}`;

  async function copy() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-stretch gap-2">
        <pre dir="ltr" className="min-w-0 flex-1 whitespace-pre-wrap break-all rounded-xl bg-night px-4 py-3 text-left text-xs leading-6 text-brand-100">
          <code>{code}</code>
        </pre>
        <button type="button" onClick={() => void copy()} className={buttonClass(copied ? "secondary" : "primary", "shrink-0 px-3 text-xs")}>
          {copied ? <IconCheck width={16} height={16} /> : <IconCopy width={16} height={16} />}
          {copied ? t("widget.copied") : t("widget.copy")}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <a href={test} target="_blank" rel="noopener" className={buttonClass("secondary", "px-3 py-2 text-xs")}>
          <IconEye width={15} height={15} /> {t("widget.testEn")}
        </a>
        <a href={`${test}&lang=ar`} target="_blank" rel="noopener" className={buttonClass("secondary", "px-3 py-2 text-xs")}>
          <IconEye width={15} height={15} /> {t("widget.testAr")}
        </a>
        <span className="text-xs text-muted">{t("widget.testHint")}</span>
      </div>
    </div>
  );
}

/** Day 14: the header shows the agent (name + avatar from the Agents page) and the business under it. */
export function WidgetPreview({ color, name, logoUrl, greeting, agent }: { color: string; name: string; logoUrl: string | null; greeting: { en: string; ar: string }; agent?: { name: string; avatar: Avatar } }) {
  const { t, i18n } = useTranslation();
  const ar = i18n.language === "ar";
  const welcome = (ar ? greeting.ar : greeting.en) || (ar ? "أهلاً! كيف نقدر نساعدك؟ 👋" : "Hi! How can we help? 👋");
  const dark = `color-mix(in srgb, ${color} 70%, #000)`;

  return (
    <Card className="overflow-hidden">
      <p className="border-b border-line px-4 py-2.5 text-xs font-semibold text-muted">{t("widget.preview")}</p>
      <div className="bg-surface-2 p-4">
        <div className="overflow-hidden rounded-2xl bg-[#f6f5f0] shadow-lg">
          <div className="flex items-center gap-2.5 px-4 py-3 text-white" style={{ background: `linear-gradient(135deg, ${color}, ${dark})` }}>
            {agent ? (
              <AgentAvatar avatar={agent.avatar} name={agent.name} logoUrl={logoUrl} size={32} />
            ) : (
              <span className="h-8 w-8 rounded-lg bg-white/15" />
            )}
            <span className="min-w-0 leading-tight">
              <bdi className="block truncate text-sm font-semibold">{agent?.name ?? name}</bdi>
              {agent && <bdi className="block truncate text-[11px] text-white/80">{name}</bdi>}
            </span>
          </div>
          <div className="space-y-2 p-3 text-[13px]">
            <p dir="auto" className="py-2 text-center text-xs text-[#65716d]">{welcome}</p>
            <p className="ms-auto w-fit max-w-[85%] rounded-2xl rounded-ee-md px-3 py-2 text-white" style={{ background: color }}>{t("widget.previewMsg")}</p>
            <p className="w-fit max-w-[85%] rounded-2xl rounded-es-md border border-[#e6e2d6] bg-white px-3 py-2 text-[#0f1f1c]">
              {t("widget.previewReply")}{" "}
              <sup className="rounded px-1 text-[10px] font-bold" style={{ color: dark, background: `color-mix(in srgb, ${color} 14%, #fff)` }}>1</sup>
            </p>
          </div>
        </div>
        <div className="mt-3 flex justify-end rtl:justify-start">
          <span className="h-12 w-12 rounded-full shadow-lg" style={{ background: `linear-gradient(135deg, ${color}, ${dark})` }} />
        </div>
      </div>
    </Card>
  );
}

export function KeyCard({ widgetKey, isOwner }: { widgetKey: string; isOwner: boolean }) {
  const { t } = useTranslation();
  const apiErrors = useApiErrors();
  const newKey = useNewWidgetKey();

  return (
    <Card className="p-5">
      <h2 className="text-sm font-semibold">{t("widget.keyTitle")}</h2>
      <p className="mt-1 text-xs text-muted">{t("widget.keyHint")}</p>
      <code dir="ltr" className="mt-3 block truncate rounded-lg bg-surface-2 px-3 py-2 text-xs">{widgetKey}</code>
      {isOwner && (
        <button
          type="button"
          disabled={newKey.isPending}
          onClick={() => window.confirm(t("widget.newKeyConfirm")) && newKey.mutate()}
          className={buttonClass("ghost", "mt-3 gap-1.5 px-0 py-1 text-xs text-red-600 hover:bg-transparent hover:text-red-700")}
        >
          <IconRefresh width={14} height={14} /> {t("widget.newKey")}
        </button>
      )}
      <div className="mt-2 space-y-2">
        <SuccessBox>{newKey.isSuccess ? t("widget.newKeyDone") : null}</SuccessBox>
        <ErrorBox>{apiErrors.message(newKey.error)}</ErrorBox>
      </div>
    </Card>
  );
}
