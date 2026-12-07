"use client";
/**
 * The logged-in dashboard.
 *
 * Flow when the page opens:
 *   1. GET /api/auth/me   → who am I, which business? (401 → go to /login)
 *   2. GET /api/team      → the people in MY business only
 *   3. If I'm the owner, show the "Add member" form → POST /api/team
 *
 * The UI hides the form from managers/reviewers, but that's only for
 * convenience. The real rule is requireRole("owner") in the API: even if
 * someone un-hides the form, the API answers 403.
 */
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ComponentType, type FormEvent, type SVGProps } from "react";
import { ROLES, type MeResponse, type PublicUser, type Role } from "@wakeel/shared";
import { api, ApiError, fieldErrors } from "@/lib/api";
import { Button, Card, ErrorBox, Field, Logo, Select, SuccessBox } from "@/components/ui";
import { IconBook, IconBot, IconCalendar, IconChat, IconLogout, IconPlus, IconReceipt, IconShield, IconUsers } from "@/components/icons";

const ROLE_INFO: Record<Role, { label: string; badge: string; can: string }> = {
  owner: {
    label: "Owner",
    badge: "bg-brand-50 text-brand-700 ring-brand-200 dark:bg-brand-950 dark:text-brand-300 dark:ring-brand-800",
    can: "Everything, including adding your team",
  },
  manager: {
    label: "Manager",
    badge: "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:ring-sky-900",
    can: "Day-to-day work: knowledge, bookings, invoices",
  },
  reviewer: {
    label: "Reviewer",
    badge: "bg-gold-100 text-gold-600 ring-gold-200 dark:bg-gold-400/10 dark:text-gold-300 dark:ring-gold-600/30",
    can: "View, and approve AI actions",
  },
};

type IconT = ComponentType<SVGProps<SVGSVGElement>>;
const NAV: { label: string; icon: IconT; soon?: string }[] = [
  { label: "Team", icon: IconUsers },
  { label: "Knowledge", icon: IconBook, soon: "Soon" },
  { label: "Agents", icon: IconBot, soon: "Soon" },
  { label: "Inbox", icon: IconChat, soon: "Soon" },
  { label: "Bookings", icon: IconCalendar, soon: "Soon" },
  { label: "Invoices", icon: IconReceipt, soon: "Soon" },
];

export default function DashboardPage() {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [team, setTeam] = useState<PublicUser[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [meRes, teamRes] = await Promise.all([
        api<MeResponse>("/api/auth/me"),
        api<{ members: PublicUser[] }>("/api/team"),
      ]);
      setMe(meRes);
      setTeam(teamRes.members);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return router.replace("/login");
      setLoadError(err instanceof Error ? err.message : "Something went wrong");
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
  }

  if (loadError) return <main className="p-8"><ErrorBox>{loadError}</ErrorBox></main>;
  if (!me) return <DashboardSkeleton />;

  const isOwner = me.user.role === "owner";
  const counts = ROLES.map((r) => ({ role: r, n: team.filter((m) => m.role === r).length }));

  return (
    <div className="flex min-h-screen flex-1">
      {/* ── Sidebar ── */}
      <aside className="bg-star-pattern sticky top-0 hidden h-screen w-64 shrink-0 flex-col p-5 text-white md:flex">
        <Logo dark href="/dashboard" />
        <div className="mt-8 rounded-xl bg-white/5 p-3 ring-1 ring-white/10">
          <p className="text-[11px] uppercase tracking-wider text-white/50">Business</p>
          <p className="truncate font-semibold">{me.business.name}</p>
        </div>
        <nav className="mt-6 space-y-1 text-sm">
          {NAV.map(({ label, icon: I, soon }) => (
            <span
              key={label}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${
                soon ? "text-white/45" : "bg-gradient-to-r from-brand-600/90 to-brand-700/60 font-semibold text-white shadow-lg shadow-black/20"
              }`}
            >
              <I />
              <span className="flex-1">{label}</span>
              {soon && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white/60">{soon}</span>}
            </span>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-3 rounded-xl bg-white/5 p-3 ring-1 ring-white/10">
          <Avatar name={me.user.name} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{me.user.name}</p>
            <p className="text-xs text-gold-300">{ROLE_INFO[me.user.role].label}</p>
          </div>
          <button onClick={logout} title="Log out" className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white">
            <IconLogout />
          </button>
        </div>
      </aside>

      {/* ── Main ── */}
      <main className="animate-rise flex-1 space-y-6 p-5 sm:p-8 lg:p-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-4 md:hidden"><Logo href="/dashboard" /></div>
            <p className="text-sm text-muted">{greeting()}, {me.user.name.split(" ")[0]} 👋</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">Team</h1>
            <p className="mt-1 text-sm text-muted">The people who can manage {me.business.name}&apos;s AI agents.</p>
          </div>
          <button onClick={logout} className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-medium text-muted hover:text-ink md:hidden">
            <IconLogout width={16} height={16} /> Log out
          </button>
        </header>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Team members" value={String(team.length)} icon={IconUsers} accent="brand" />
          {counts.map(({ role, n }) => (
            <Stat key={role} label={`${ROLE_INFO[role].label}s`} value={String(n)} icon={role === "reviewer" ? IconShield : role === "manager" ? IconBook : IconUsers} accent={role === "reviewer" ? "gold" : "plain"} />
          ))}
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
          <Card>
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="font-semibold">Members</h2>
              <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                <IconShield width={14} height={14} className="text-brand-600" /> Only visible to {me.business.name}
              </span>
            </div>
            <ul className="divide-y divide-line">
              {team.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-surface-2/60">
                  <Avatar name={m.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {m.name}
                      {m.id === me.user.id && <span className="ml-1.5 text-xs font-normal text-muted">(you)</span>}
                    </p>
                    <p className="truncate text-xs text-muted">{m.email}</p>
                  </div>
                  <RoleBadge role={m.role} />
                </li>
              ))}
            </ul>
          </Card>

          {isOwner ? (
            <AddMemberForm onAdded={(m) => setTeam((t) => [...t, m])} />
          ) : (
            <Card className="p-5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-gold-100 text-gold-600 dark:bg-gold-400/10 dark:text-gold-300"><IconShield /></span>
              <h2 className="mt-4 font-semibold">You&apos;re a {ROLE_INFO[me.user.role].label}</h2>
              <p className="mt-1 text-sm text-muted">{ROLE_INFO[me.user.role].can}. Only the owner can add team members.</p>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

const AVATAR_COLORS = ["from-brand-500 to-brand-700", "from-gold-300 to-gold-500", "from-sky-400 to-sky-600", "from-rose-400 to-rose-600", "from-violet-400 to-violet-600"];

function Avatar({ name }: { name: string }) {
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const color = AVATAR_COLORS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length];
  return <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br ${color} text-xs font-bold text-white`}>{initials}</span>;
}

function RoleBadge({ role }: { role: Role }) {
  const info = ROLE_INFO[role];
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${info.badge}`} title={info.can}>{info.label}</span>;
}

function Stat({ label, value, icon: I, accent }: { label: string; value: string; icon: IconT; accent: "brand" | "gold" | "plain" }) {
  const tone =
    accent === "brand"
      ? "bg-brand-600 text-white"
      : accent === "gold"
        ? "bg-gold-100 text-gold-600 dark:bg-gold-400/10 dark:text-gold-300"
        : "bg-surface-2 text-brand-700 dark:text-brand-300";
  return (
    <Card className="flex items-center gap-4 p-4">
      <span className={`grid h-11 w-11 place-items-center rounded-xl ${tone}`}><I /></span>
      <div>
        <p className="text-2xl font-bold leading-none">{value}</p>
        <p className="mt-1 text-xs text-muted">{label}</p>
      </div>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-1">
      <div className="bg-star-pattern hidden w-64 md:block" />
      <div className="flex-1 space-y-4 p-10">
        {[40, 64, 120, 260].map((h, i) => (
          <div key={i} className="animate-pulse rounded-2xl bg-surface-2" style={{ height: h, width: i < 2 ? `${30 + i * 20}%` : "100%" }} />
        ))}
      </div>
    </div>
  );
}

function AddMemberForm({ onAdded }: { onAdded: (m: PublicUser) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const { member } = await api<{ member: PublicUser }>("/api/team", {
        method: "POST",
        body: { name: form.get("name"), email: form.get("email"), role: form.get("role"), password: form.get("password") },
      });
      onAdded(member);
      setDone(`${member.name} added as ${ROLE_INFO[member.role].label}. Share the password with them; they can log in now.`);
      formEl.reset();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const fields = fieldErrors(error);
  return (
    <Card className="p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300"><IconPlus /></span>
        <div>
          <h2 className="font-semibold">Add a team member</h2>
          <p className="text-xs text-muted">They join your business only.</p>
        </div>
      </div>
      <form onSubmit={onSubmit} className="mt-5 space-y-4" noValidate>
        <Field label="Name" name="name" placeholder="Huda Al-Harbi" required error={fields.name} />
        <Field label="Email" name="email" type="email" placeholder="huda@clinic.sa" required error={fields.email} />
        <Select label="Role" name="role" defaultValue="manager">
          {ROLES.map((r) => (
            <option key={r} value={r}>{ROLE_INFO[r].label} · {ROLE_INFO[r].can}</option>
          ))}
        </Select>
        <Field label="Temporary password" name="password" type="password" autoComplete="new-password" hint="At least 8 characters. Share it privately." required error={fields.password} />
        <ErrorBox>{error instanceof ApiError && !Object.keys(fields).length ? error.message : null}</ErrorBox>
        <SuccessBox>{done}</SuccessBox>
        <Button type="submit" busy={busy} className="w-full"><IconPlus width={16} height={16} /> Add member</Button>
      </form>
    </Card>
  );
}
