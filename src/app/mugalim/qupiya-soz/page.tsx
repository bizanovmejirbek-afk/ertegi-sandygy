import type { Metadata } from "next";
import { SetPasswordForm } from "@/components/TeacherForms";
import { NOT_CONNECTED, serverEnv } from "@/lib/env";
import { requireTeacher } from "@/synyp/teacher";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Жаңа құпия сөз — Ертегі сандығы" };

/** Set a password: reached from the invite link, which already signed the teacher in. */
export default async function QupiyaSozPage() {
  const ready = serverEnv() !== null;
  if (ready) await requireTeacher();
  return (
    <main className="mx-auto w-full max-w-[560px] px-5 pb-20 pt-6">
      <h1 className="font-tale text-3xl font-bold text-ink">Жаңа құпия сөз ойлап табыңыз</h1>
      {ready ? <SetPasswordForm /> : <p className="mt-6 font-ui text-lg text-muted">{NOT_CONNECTED}</p>}
    </main>
  );
}
