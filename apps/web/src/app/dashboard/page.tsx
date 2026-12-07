"use client";
/**
 * The logged-in dashboard (Day 4 version).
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
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ROLES, type MeResponse, type PublicUser, type Role } from "@wakeel/shared";
import { api, ApiError, fieldErrors } from "@/lib/api";
import { Button, ErrorBox, Field } from "@/components/ui";

const ROLE_INFO: Record<Role, { label: string; color: string; can: string }> = {
  owner: { label: "Owner", color: "bg-teal-100 text-teal-800", can: "Everything, including adding your team" },
  manager: { label: "Manager", color: "bg-sky-100 text-sky-800", can: "Day-to-day work: knowledge, bookings, invoices" },
  reviewer: { label: "Reviewer", color: "bg-amber-100 text-amber-800", can: "View, and approve AI actions" },
};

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
  if (!me) return <main className="p-8 text-sm text-zinc-500">Loading your dashboard…</main>;

  const isOwner = me.user.role === "owner";
  return (
    <div className="flex flex-1">
      <aside className="hidden w-56 shrink-0 border-r border-zinc-200 p-5 sm:block dark:border-zinc-800">
        <p className="font-bold text-teal-700">Wakeel AI</p>
        <nav className="mt-6 space-y-1 text-sm">
          <span className="block rounded-md bg-zinc-100 px-3 py-2 font-medium dark:bg-zinc-800">Team</span>
          <span className="block px-3 py-2 text-zinc-400">Knowledge (Day 7)</span>
          <span className="block px-3 py-2 text-zinc-400">Chats (Day 10)</span>
          <span className="block px-3 py-2 text-zinc-400">Bookings (Day 14)</span>
        </nav>
      </aside>

      <main className="flex-1 space-y-6 p-6 sm:p-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-zinc-500">Business</p>
            <h1 className="text-2xl font-bold">{me.business.name}</h1>
            <p className="mt-1 text-xs text-zinc-400">ID {me.business.id} · slug {me.business.slug}</p>
          </div>
          <div className="text-right">
            <p className="text-sm font-medium">{me.user.name}</p>
            <p className="text-xs text-zinc-500">{me.user.email}</p>
            <div className="mt-1 flex items-center justify-end gap-2">
              <RoleBadge role={me.user.role} />
              <button onClick={logout} className="text-xs text-zinc-500 hover:text-red-600 hover:underline">Log out</button>
            </div>
          </div>
        </header>

        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3 dark:border-zinc-800">
            <h2 className="font-semibold">Team ({team.length})</h2>
            <span className="text-xs text-zinc-500">Only people in {me.business.name}</span>
          </div>
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {team.map((m) => (
              <li key={m.id} className="flex items-center justify-between px-5 py-3 text-sm">
                <div>
                  <p className="font-medium">{m.name}{m.id === me.user.id && <span className="text-zinc-400"> (you)</span>}</p>
                  <p className="text-xs text-zinc-500">{m.email}</p>
                </div>
                <RoleBadge role={m.role} />
              </li>
            ))}
          </ul>
        </section>

        {isOwner ? (
          <AddMemberForm onAdded={(m) => setTeam((t) => [...t, m])} />
        ) : (
          <p className="rounded-lg bg-zinc-50 px-4 py-3 text-sm text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
            Only the owner can add team members. Your role: <b>{ROLE_INFO[me.user.role].label}</b>, {ROLE_INFO[me.user.role].can.toLowerCase()}.
          </p>
        )}
      </main>
    </div>
  );
}

function RoleBadge({ role }: { role: Role }) {
  const info = ROLE_INFO[role];
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${info.color}`} title={info.can}>{info.label}</span>;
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
    <section className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
      <h2 className="font-semibold">Add a team member</h2>
      <p className="mb-4 text-xs text-zinc-500">They join your business only. Email invites come in a later day.</p>
      <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Field label="Name" name="name" required error={fields.name} />
        <Field label="Email" name="email" type="email" required error={fields.email} />
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">Role</span>
          <select name="role" defaultValue="manager" className="w-full rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900">
            {ROLES.map((r) => (
              <option key={r} value={r}>{ROLE_INFO[r].label}: {ROLE_INFO[r].can}</option>
            ))}
          </select>
        </label>
        <Field label="Temporary password" name="password" type="password" autoComplete="new-password" required error={fields.password} />
        <div className="space-y-2 sm:col-span-2">
          <ErrorBox>{error instanceof ApiError && !Object.keys(fields).length ? error.message : null}</ErrorBox>
          {done && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{done}</p>}
          <Button type="submit" busy={busy}>Add member</Button>
        </div>
      </form>
    </section>
  );
}
