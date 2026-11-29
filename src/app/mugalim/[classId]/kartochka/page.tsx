import type { Metadata } from "next";
import { LoginCards } from "@/components/teacher/LoginCards";
import { NOT_CONNECTED } from "@/lib/env";
import { loadOwnClass } from "../load-class";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Кіру карточкалары — Ертегі сандығы" };

/** Printable login cards for one class (8 per A4). */
export default async function KartochkaPage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const data = await loadOwnClass(classId);
  return (
    <main className="mx-auto w-full max-w-[1080px] px-5 pb-20 pt-6 print:max-w-none print:p-0">
      <h1 className="font-tale text-3xl font-bold text-ink print:hidden">
        Кіру карточкалары{data ? ` — ${data.cls.name}` : ""}
      </h1>
      {data ? (
        <LoginCards
          classId={data.cls.id}
          className={data.cls.name}
          code={data.cls.code}
          count={data.cls.studentCount}
        />
      ) : (
        <p className="mt-6 font-ui text-lg text-muted">{NOT_CONNECTED}</p>
      )}
    </main>
  );
}
