"use client";
/**
 * Day 5: the MAIN LAYOUT of the logged-in area (app/[lang]/dashboard/layout.tsx).
 * Every dashboard page (Team today; Knowledge, Inbox, Bookings… later) is
 * rendered inside it, so the sidebar, the language switch and logout are
 * written once.
 *
 * It also guards the area (a "protected route"), in two layers:
 *   1. proxy.ts: no session cookie at all → redirect to /{lang}/login
 *      before the page even loads (fast, but can't check the database).
 *   2. here: GET /api/auth/me. If the API says 401 (session expired or
 *      logged out elsewhere) → go to /{lang}/login.
 * The result (who I am + my business) is shared with every page through
 * React context: const me = useMe();  (null while it's still loading)
 *
 * The layout ALWAYS renders {children}, even while loading: each page shows
 * its own skeleton. (Next.js checks every page can render for instant
 * navigation; a layout that hides its children breaks that check.)
 *
 * RTL: the sidebar is the first child of a flex row, so it sits on the LEFT
 * in English and on the RIGHT in Arabic, with no special code.
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import { useTranslation } from "react-i18next";
import type { MeResponse } from "@wakeel/shared";
import { api, ApiError } from "@/lib/api";
import { useApiErrors } from "@/i18n/useApiErrors";
import { useLocale } from "@/i18n/useLocale";
import { IconBook, IconBot, IconCalendar, IconChat, IconClose, IconLogout, IconMenu, IconReceipt, IconSettings, IconUsers } from "../icons";
import { LanguageSwitcher } from "../LanguageSwitcher";
import { ErrorBox, Logo } from "../ui";
import { Avatar } from "./people";

type IconT = ComponentType<SVGProps<SVGSVGElement>>;
type NavKey = "team" | "knowledge" | "agents" | "inbox" | "bookings" | "invoices" | "settings";

// `path` = a page that exists. No path = coming on a later day ("Soon").
const NAV: { key: NavKey; icon: IconT; path?: string }[] = [
  { key: "team", icon: IconUsers, path: "/dashboard" },
  { key: "knowledge", icon: IconBook, path: "/dashboard/knowledge" }, // Day 7
  { key: "agents", icon: IconBot, path: "/dashboard/agents" }, // Day 10
  { key: "inbox", icon: IconChat },
  { key: "bookings", icon: IconCalendar },
  { key: "invoices", icon: IconReceipt },
  { key: "settings", icon: IconSettings, path: "/dashboard/settings" }, // Day 6
];

const MeContext = createContext<{ me: MeResponse | null; refresh: () => void }>({ me: null, refresh: () => {} });

/** Who is logged in, and their business. null until /api/auth/me answers. */
export function useMe(): MeResponse | null {
  return useContext(MeContext).me;
}

/** Day 6: reload "me" after a page changes it (e.g. the business name or logo in Settings). */
export function useRefreshMe(): () => void {
  return useContext(MeContext).refresh;
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const { href } = useLocale();
  const errors = useApiErrors();
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const loadMe = () =>
    api<MeResponse>("/api/auth/me")
      .then(setMe)
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) router.replace(href("/login"));
        else setLoadError(err);
      });

  useEffect(() => {
    void loadMe();
    // Only once per visit to the dashboard area (not on every page change inside it).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close the mobile menu after navigating.
  useEffect(() => setMenuOpen(false), [pathname]);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace(href("/login"));
  }

  const sidebar = <Sidebar me={me} onLogout={logout} />;
  return (
    <MeContext.Provider value={{ me, refresh: () => void loadMe() }}>
      <div className="flex min-h-screen flex-1">
        {/* Desktop: fixed sidebar on the start side. */}
        <aside className="bg-star-pattern sticky top-0 hidden h-screen w-64 shrink-0 flex-col p-5 text-white md:flex">{sidebar}</aside>

        {/* Mobile: the same sidebar as a drawer that slides from the start side. */}
        {menuOpen && (
          <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal>
            <button className="absolute inset-0 bg-black/40" aria-label="Close" onClick={() => setMenuOpen(false)} />
            <aside className="bg-star-pattern animate-rise absolute inset-y-0 start-0 flex w-72 flex-col p-5 text-white shadow-2xl">
              <button onClick={() => setMenuOpen(false)} className="absolute end-3 top-3 rounded-lg p-2 text-white/70 hover:bg-white/10" aria-label="Close">
                <IconClose />
              </button>
              {sidebar}
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <MobileBar onMenu={() => setMenuOpen(true)} />
          {loadError ? <main className="p-8"><ErrorBox>{errors.message(loadError)}</ErrorBox></main> : children}
        </div>
      </div>
    </MeContext.Provider>
  );
}

function Sidebar({ me, onLogout }: { me: MeResponse | null; onLogout: () => void }) {
  const { t } = useTranslation();
  const { href } = useLocale();
  const pathname = usePathname();

  return (
    <>
      <Logo dark href={href("/dashboard")} />
      <div className="mt-8 flex items-center gap-3 rounded-xl bg-white/5 p-3 ring-1 ring-white/10">
        {me?.business.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- a small CDN image; next/image would need the Cloudinary domain configured
          <img src={me.business.logoUrl} alt="" className="h-9 w-9 shrink-0 rounded-lg bg-white object-contain p-0.5" />
        )}
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-white/50">{t("nav.business")}</p>
          {me ? <p className="truncate font-semibold"><bdi>{me.business.name}</bdi></p> : <p className="mt-1 h-5 w-32 animate-pulse rounded bg-white/10" />}
        </div>
      </div>

      <nav className="mt-6 space-y-1 text-sm">
        {NAV.map(({ key, icon: I, path }) => {
          const label = t(`nav.${key}`);
          if (!path) {
            return (
              <span key={key} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-white/45">
                <I />
                <span className="flex-1">{label}</span>
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white/60">{t("common.soon")}</span>
              </span>
            );
          }
          const active = pathname === href(path);
          return (
            <Link
              key={key}
              href={href(path)}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${
                active
                  ? "bg-gradient-to-r from-brand-600/90 to-brand-700/60 font-semibold text-white shadow-lg shadow-black/20 rtl:bg-gradient-to-l"
                  : "text-white/75 hover:bg-white/5 hover:text-white"
              }`}
            >
              <I />
              <span className="flex-1">{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto space-y-3">
        <LanguageSwitcher dark className="w-full justify-center" />
        <div className="flex items-center gap-3 rounded-xl bg-white/5 p-3 ring-1 ring-white/10">
          {me ? <Avatar name={me.user.name} /> : <span className="h-9 w-9 animate-pulse rounded-full bg-white/10" />}
          <div className="min-w-0 flex-1">
            {/* <bdi> = "bidirectional isolate": an Arabic name inside an English page (or
                the reverse) keeps its own direction without moving the text around it. */}
            <p className="truncate text-sm font-semibold"><bdi>{me?.user.name ?? "…"}</bdi></p>
            <p className="text-xs text-gold-300">{me ? t(`roles.${me.user.role}.label`) : ""}</p>
          </div>
          <button onClick={onLogout} title={t("common.logout")} aria-label={t("common.logout")} className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white">
            <IconLogout />
          </button>
        </div>
      </div>
    </>
  );
}

function MobileBar({ onMenu }: { onMenu: () => void }) {
  const { t } = useTranslation();
  const { href } = useLocale();
  return (
    <div className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 py-3 backdrop-blur md:hidden">
      <button onClick={onMenu} className="rounded-lg p-2 text-ink hover:bg-surface-2" aria-label={t("nav.menu")}>
        <IconMenu />
      </button>
      <Logo href={href("/dashboard")} />
      <LanguageSwitcher className="px-2.5 py-1.5" />
    </div>
  );
}
