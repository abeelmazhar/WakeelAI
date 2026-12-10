"use client";
/**
 * Dashboard → Team page. The frame around it (sidebar, logout, language
 * switch, login check) comes from ../layout.tsx → DashboardShell.
 *
 * Flow when the page opens:
 *   1. useMe()       → who am I, which business? (cached; null at first)
 *   2. useTeam()     → GET /api/team, the people in MY business only
 *   3. If I'm the owner, show the "Add member" form → useAddMember() → POST /api/team
 *
 * Loading: the page frame shows at once; only the parts still waiting for
 * the API (greeting, numbers, the member list) are skeletons.
 *
 * The UI hides the form from managers/reviewers, but that's only for
 * convenience. The real rule is requireRole("owner") in the API: even if
 * someone un-hides the form, the API answers 403.
 */
import { useState, type ComponentType, type FormEvent, type SVGProps } from "react";
import { useTranslation } from "react-i18next";
import { ROLES, type AddMemberInput, type Role } from "@wakeel/shared";
import { useMe } from "@/queries/auth";
import { useAddMember, useTeam } from "@/queries/team";
import { useApiErrors } from "@/i18n/useApiErrors";
import { Button, Card, ErrorBox, Field, Select, Skeleton, SuccessBox } from "@/components/ui";
import { IconBook, IconPlus, IconShield, IconUsers } from "@/components/icons";
import { Avatar, RoleBadge } from "@/components/dashboard/people";

type IconT = ComponentType<SVGProps<SVGSVGElement>>;

export default function TeamPage() {
  const { t } = useTranslation();
  const errors = useApiErrors();
  const me = useMe();
  const { data: team, error: loadError } = useTeam();

  const members = team ?? [];
  const counts = ROLES.map((r) => ({ role: r, n: members.filter((m) => m.role === r).length }));
  const business = me ? "⁨" + me.business.name + "⁩" : "…";

  return (
    <main className="animate-rise flex-1 space-y-6 p-5 sm:p-8 lg:p-10">
      <header>
        {me ? (
          <p className="text-sm text-muted">
            {t("greeting.hello", { greeting: t(`greeting.${partOfDay()}`), name: "⁨" + me.user.name.split(" ")[0] + "⁩" })} 👋
          </p>
        ) : (
          <Skeleton className="h-5 w-48" />
        )}
        <h1 className="mt-1 text-3xl font-bold tracking-tight">{t("team.title")}</h1>
        {/* ⁨…⁩ (and <bdi>) ISOLATE a name whose direction may differ from the
            page, e.g. an English business name inside an Arabic sentence. */}
        {me ? <p className="mt-1 text-sm text-muted">{t("team.subtitle", { business })}</p> : <Skeleton className="mt-2 h-4 w-72" />}
      </header>

      <ErrorBox>{errors.message(loadError)}</ErrorBox>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={t("team.total")} value={team ? members.length : null} icon={IconUsers} accent="brand" />
        {counts.map(({ role, n }) => (
          <Stat
            key={role}
            label={t(`roles.${role}.plural`)}
            value={team ? n : null}
            icon={role === "reviewer" ? IconShield : role === "manager" ? IconBook : IconUsers}
            accent={role === "reviewer" ? "gold" : "plain"}
          />
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
            <h2 className="font-semibold">
              {t("team.members")}{" "}
              {team && <span className="ms-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-muted">{t("team.count", { count: members.length })}</span>}
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs text-muted">
              <IconShield width={14} height={14} className="text-brand-600" /> {t("team.onlyVisible", { business })}
            </span>
          </div>
          <ul className="divide-y divide-line">
            {!team && !loadError && [0, 1, 2].map((i) => <MemberSkeleton key={i} />)}
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-surface-2/60">
                <Avatar name={m.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    <bdi>{m.name}</bdi>
                    {m.id === me?.user.id && <span className="ms-1.5 text-xs font-normal text-muted">{t("common.you")}</span>}
                  </p>
                  {/* Emails are always left-to-right; rtl:text-right keeps them on the page's side. */}
                  <p dir="ltr" className="truncate text-xs text-muted rtl:text-right">{m.email}</p>
                </div>
                <RoleBadge role={m.role} />
              </li>
            ))}
          </ul>
        </Card>

        {!me ? (
          <Card className="space-y-4 p-5">
            <Skeleton className="h-10 w-10 rounded-xl" />
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-full" />
          </Card>
        ) : me.user.role === "owner" ? (
          <AddMemberForm />
        ) : (
          <Card className="p-5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-gold-100 text-gold-600 dark:bg-gold-400/10 dark:text-gold-300"><IconShield /></span>
            <h2 className="mt-4 font-semibold">{t("team.youAre", { role: t(`roles.${me.user.role}.label`) })}</h2>
            <p className="mt-1 text-sm text-muted">{t("team.onlyOwner", { can: t(`roles.${me.user.role}.can`) })}</p>
          </Card>
        )}
      </div>
    </main>
  );
}

function MemberSkeleton() {
  return (
    <li className="flex items-center gap-3 px-5 py-3.5">
      <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
      <div className="flex-1 space-y-1.5">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-3 w-48" />
      </div>
      <Skeleton className="h-5 w-16 rounded-full" />
    </li>
  );
}

function partOfDay(): "morning" | "afternoon" | "evening" {
  const h = new Date().getHours();
  return h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";
}

/** value null = still loading → a skeleton in place of the number. */
function Stat({ label, value, icon: I, accent }: { label: string; value: number | null; icon: IconT; accent: "brand" | "gold" | "plain" }) {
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
        {value === null ? <Skeleton className="h-6 w-8" /> : <p className="text-2xl font-bold leading-none">{value}</p>}
        <p className="mt-1 text-xs text-muted">{label}</p>
      </div>
    </Card>
  );
}

function AddMemberForm() {
  const { t } = useTranslation();
  const errors = useApiErrors();
  const addMember = useAddMember();
  const [done, setDone] = useState<string | null>(null);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    setDone(null);
    const body = Object.fromEntries(new FormData(formEl)) as AddMemberInput; // the API checks every field
    addMember.mutate(body, {
      onSuccess: ({ member }) => {
        setDone(t("team.add.done", { name: "⁨" + member.name + "⁩", role: t(`roles.${member.role as Role}.label`) }));
        formEl.reset();
      },
    });
  }

  const error = addMember.error;
  const fields = errors.fields(error);
  return (
    <Card className="p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300"><IconPlus /></span>
        <div>
          <h2 className="font-semibold">{t("team.add.title")}</h2>
          <p className="text-xs text-muted">{t("team.add.subtitle")}</p>
        </div>
      </div>
      <form onSubmit={onSubmit} className="mt-5 space-y-4" noValidate>
        <Field label={t("team.add.name")} name="name" dir="auto" placeholder={t("team.add.namePlaceholder")} required error={fields.name} />
        <Field label={t("team.add.email")} name="email" type="email" dir="ltr" placeholder="huda@clinic.sa" required error={fields.email} />
        <Select label={t("team.add.role")} name="role" defaultValue="manager">
          {ROLES.map((r) => (
            <option key={r} value={r}>{t(`roles.${r}.label`)} · {t(`roles.${r}.can`)}</option>
          ))}
        </Select>
        <Field label={t("team.add.password")} name="password" type="password" dir="ltr" autoComplete="new-password" hint={t("team.add.passwordHint")} required error={fields.password} />
        <ErrorBox>{errors.topMessage(error)}</ErrorBox>
        <SuccessBox>{done}</SuccessBox>
        <Button type="submit" busy={addMember.isPending} className="w-full"><IconPlus width={16} height={16} /> {t("team.add.submit")}</Button>
      </form>
    </Card>
  );
}
