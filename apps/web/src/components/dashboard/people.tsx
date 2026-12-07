"use client";
/** Small pieces about people, shared by the dashboard pages. */
import type { Role } from "@wakeel/shared";
import { useTranslation } from "react-i18next";

export const ROLE_BADGE: Record<Role, string> = {
  owner: "bg-brand-50 text-brand-700 ring-brand-200 dark:bg-brand-950 dark:text-brand-300 dark:ring-brand-800",
  manager: "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:ring-sky-900",
  reviewer: "bg-gold-100 text-gold-600 ring-gold-200 dark:bg-gold-400/10 dark:text-gold-300 dark:ring-gold-600/30",
};

export function RoleBadge({ role }: { role: Role }) {
  const { t } = useTranslation();
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${ROLE_BADGE[role]}`} title={t(`roles.${role}.can`)}>
      {t(`roles.${role}.label`)}
    </span>
  );
}

const AVATAR_COLORS = ["from-brand-500 to-brand-700", "from-gold-300 to-gold-500", "from-sky-400 to-sky-600", "from-rose-400 to-rose-600", "from-violet-400 to-violet-600"];

/** Initials in a coloured circle. Works for Arabic names too. */
export function Avatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const color = AVATAR_COLORS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length];
  return (
    <span dir="auto" className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br ${color} text-xs font-bold text-white`}>
      {initials}
    </span>
  );
}
