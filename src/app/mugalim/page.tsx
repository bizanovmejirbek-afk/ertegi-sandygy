import type { Metadata } from "next";
import { NOT_CONNECTED, serverEnv } from "@/lib/env";
import { requireTeacher } from "@/synyp/teacher";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Менің сыныптарым — Ертегі сандығы" };

/** Placeholder teacher home (Task 8 replaces it): only checks the sign-in. */
export default async function MugalimPage() {
  const ready = serverEnv() !== null;
  if (ready) await requireTeacher();
  return (
    <main className="mx-auto w-full max-w-[1080px] px-5 pb-20 pt-6">
      <h1 className="font-tale text-3xl font-bold text-ink">Менің сыныптарым</h1>
      {!ready && <p className="mt-6 font-ui text-lg text-muted">{NOT_CONNECTED}</p>}
    </main>
  );
}
