import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TeacherLoginForm } from "@/components/TeacherForms";
import { NOT_CONNECTED, serverEnv } from "@/lib/env";
import { getTeacher } from "@/synyp/teacher";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Мұғалімнің кіруі — Ертегі сандығы" };

const LINK_FAILED = "Сілтеме ескірген немесе қате. Әкімшіден жаңа сілтеме сұраңыз.";

/** Teacher sign-in (invite only: there is no sign-up). */
export default async function MugalimKiruPage({ searchParams }: { searchParams: Promise<{ qate?: string }> }) {
  const ready = serverEnv() !== null;
  if (ready && (await getTeacher())) redirect("/mugalim");
  const { qate } = await searchParams;
  return (
    <main className="mx-auto w-full max-w-[560px] px-5 pb-20 pt-6">
      <h1 className="font-tale text-3xl font-bold text-ink">Мұғалімнің кіруі</h1>
      {ready ? (
        <>
          {qate === "1" && (
            <p role="alert" className="mt-4 font-ui text-base font-bold text-kg">
              {LINK_FAILED}
            </p>
          )}
          <TeacherLoginForm />
        </>
      ) : (
        <p className="mt-6 font-ui text-lg text-muted">{NOT_CONNECTED}</p>
      )}
    </main>
  );
}
