"use client";
/**
 * Logo upload. The file goes straight to PUT /api/business/logo as the
 * request body (no form, no JSON). The API checks the real file type,
 * sends it to Cloudinary, and answers with the updated business.
 * useLogo() puts that business in the cache, so this preview, the page and
 * the sidebar all show the new logo without any callback.
 */
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLogo } from "@/queries/business";
import { useApiErrors } from "@/i18n/useApiErrors";
import { buttonClass } from "../ui";
import { FieldError } from "./editors";

const MAX_BYTES = 2 * 1024 * 1024;

export function LogoUploader({ logoUrl, name, disabled }: { logoUrl: string | null; name: string; disabled?: boolean }) {
  const { t } = useTranslation();
  const errors = useApiErrors();
  const input = useRef<HTMLInputElement>(null);
  const logo = useLogo();
  const [tooBig, setTooBig] = useState(false);
  const busy = logo.isPending;

  /** A file → upload it; null → remove the logo. */
  function change(file: File | null) {
    setTooBig(false);
    logo.mutate(file, {
      onSettled: () => {
        if (input.current) input.current.value = ""; // allow picking the same file again
      },
    });
  }

  function onPick(file: File | undefined) {
    if (!file) return;
    // Checked here for a quick message; the API checks again (size AND real type).
    if (file.size > MAX_BYTES) return setTooBig(true);
    change(file);
  }

  const initials = name.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="flex items-center gap-4">
      <div className="relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl border border-line bg-surface-2">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Cloudinary already resizes and serves it from a CDN
          <img src={logoUrl} alt={t("settings.profile.logo")} className="h-full w-full bg-white object-contain p-1.5" />
        ) : (
          <span dir="auto" className="text-xl font-bold text-muted">{initials}</span>
        )}
        {busy && <span className="absolute inset-0 grid place-items-center bg-surface/70"><span className="h-5 w-5 animate-spin rounded-full border-2 border-brand-600 border-e-transparent" /></span>}
      </div>
      <div>
        <p className="text-sm font-medium">{t("settings.profile.logo")}</p>
        <p className="text-xs text-muted">{t("settings.profile.logoHint")}</p>
        {!disabled && (
          <div className="mt-2 flex gap-2">
            <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => onPick(e.target.files?.[0])} />
            <button type="button" disabled={busy} onClick={() => input.current?.click()} className={buttonClass("secondary", "px-3 py-1.5 text-xs")}>
              {t(logoUrl ? "settings.profile.change" : "settings.profile.upload")}
            </button>
            {logoUrl && (
              <button type="button" disabled={busy} onClick={() => change(null)} className={buttonClass("ghost", "px-3 py-1.5 text-xs text-red-600")}>
                {t("settings.profile.remove")}
              </button>
            )}
          </div>
        )}
        <FieldError>{tooBig ? t("settings.profile.tooBig") : (errors.message(logo.error) ?? undefined)}</FieldError>
      </div>
    </div>
  );
}
