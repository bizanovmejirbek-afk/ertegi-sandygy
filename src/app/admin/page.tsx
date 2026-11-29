import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AiSettingsForm } from "@/components/AiSettingsForm";
import { InviteForm, ResetPasswordButton } from "@/components/TeacherForms";
import { getStore } from "@/synyp/get-store";
import { aiUsageSummary } from "@/synyp/uki-admin";
import { NOT_CONNECTED, serverEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getTeacher, isAdmin } from "@/synyp/teacher";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Әкімші — Ертегі сандығы", robots: { index: false } };

function day(iso: string | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
}

/** Admin only (ADMIN_EMAILS): teachers list, the invite form and password reset. Everyone else gets 404. */
export default async function AdminPage() {
  const env = serverEnv();
  if (!env) {
    return (
      <main className="mx-auto w-full max-w-[680px] px-5 pb-20 pt-6">
        <h1 className="font-tale text-3xl font-bold text-ink">Әкімші</h1>
        <p className="mt-6 font-ui text-lg text-muted">{NOT_CONNECTED}</p>
      </main>
    );
  }

  const me = await getTeacher();
  if (!me || !isAdmin(me.email)) notFound();

  const admin = createSupabaseAdminClient(env);
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const teachers = error
    ? null
    : data.users
        .map((u) => ({ id: u.id, email: u.email ?? "", created: u.created_at }))
        .sort((a, b) => a.email.localeCompare(b.email));

  return (
    <main className="mx-auto w-full max-w-[680px] px-5 pb-20 pt-6">
      <h1 className="font-tale text-3xl font-bold text-ink">Әкімші</h1>
      <InviteForm />
      <AiUsage />

      <h2 className="mt-10 font-tale text-2xl font-bold text-ink">Мұғалімдер</h2>
      {teachers === null ? (
        <p role="alert" className="mt-3 font-ui text-base font-bold text-kg">
          Тізімді жүктеу мүмкін болмады.
        </p>
      ) : (
        <table className="mt-4 w-full border-collapse font-ui text-base text-ink">
          <thead>
            <tr className="border-b border-muted/40 text-left">
              <th scope="col" className="py-2 pr-4">
                E-mail
              </th>
              <th scope="col" className="py-2 pr-4">
                Қосылған күні
              </th>
              <th scope="col" className="py-2">
                Құпия сөз
              </th>
            </tr>
          </thead>
          <tbody>
            {teachers.map((t) => (
              <tr key={t.id} className="border-b border-muted/20">
                <td className="py-2 pr-4 break-all">{t.email || "—"}</td>
                <td className="py-2 pr-4 whitespace-nowrap">{day(t.created)}</td>
                <td className="py-2">{t.email ? <ResetPasswordButton email={t.email} /> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

/** «Ақылды үкі»: this month's use and estimated cost, and the site-wide limits. */
async function AiUsage() {
  const store = getStore();
  if (!store) return null;
  const u = await aiUsageSummary(store, new Date());
  const n = (x: number) => x.toLocaleString("ru-RU");
  return (
    <section className="mt-10">
      <h2 className="font-tale text-2xl font-bold text-ink">Ақылды үкі шығыны</h2>
      <ul className="mt-3 list-none p-0 font-ui text-base text-ink">
        <li>{`Бүгін: ${n(u.today)} сұрақ`}</li>
        <li>{`Осы ай: ${n(u.monthCalls)} сұрақ, ${n(u.input)} кіріс + ${n(u.output)} шығыс токен`}</li>
        <li className="font-bold">{`Шамамен ≈ ${u.costUsd.toFixed(2)} $ (бюджет: ${u.settings.monthlyBudgetUsd} $)`}</li>
      </ul>
      <AiSettingsForm daily={u.settings.siteDailyLimit} budget={u.settings.monthlyBudgetUsd} />
    </section>
  );
}
