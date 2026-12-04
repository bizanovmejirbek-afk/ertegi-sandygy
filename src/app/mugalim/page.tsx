import type { Metadata } from "next";
import Link from "next/link";
import { ClassForm } from "@/components/teacher/ClassForm";
import { NOT_CONNECTED, serverEnv } from "@/lib/env";
import { getStore } from "@/synyp/get-store";
import { requireTeacher } from "@/synyp/teacher";
import { signOutTeacher } from "./actions-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Менің сыныптарым — Ертегі сандығы" };

const SIGN_OUT =
  "inline-flex min-h-11 items-center justify-center rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] bg-card px-5 py-2 font-ui text-base font-bold text-ink hover:bg-paper-2 active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** Teacher home: the teacher's classes and the «Жаңа сынып» form. */
export default async function MugalimPage() {
  // Teacher sign-in needs Supabase; without it there is no class section.
  const store = serverEnv() ? getStore() : null;
  if (!store) {
    return (
      <main className="mx-auto w-full max-w-[1080px] px-5 pb-20 pt-6">
        <h1 className="font-tale text-3xl font-bold text-ink">Менің сыныптарым</h1>
        <p className="mt-6 font-ui text-lg text-muted">{NOT_CONNECTED}</p>
      </main>
    );
  }
  const teacher = await requireTeacher();
  const classes = await store.classesOf(teacher.id);
  return (
    <main className="mx-auto w-full max-w-[1080px] px-5 pb-20 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-tale text-3xl font-bold text-ink">Менің сыныптарым</h1>
        <form action={signOutTeacher} className="flex items-center gap-3">
          <span className="font-ui text-base text-muted">{teacher.email}</span>
          <button type="submit" className={SIGN_OUT}>
            Шығу
          </button>
        </form>
      </div>
      {classes.length > 0 && (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {classes.map((c) => (
            <li key={c.id}>
              <Link
                href={`/mugalim/${c.id}`}
                className="block rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] bg-card p-5 hover:bg-paper-2 active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <span className="block font-tale text-2xl font-bold text-ink">{c.name}</span>
                <span className="mt-1 block font-ui text-base text-muted">
                  Код: <span className="font-bold tracking-wider text-ink">{c.code}</span> · Оқушылар:{" "}
                  <span className="font-bold text-ink">{c.studentCount}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="max-w-[560px]">
        <ClassForm />
      </div>
    </main>
  );
}
