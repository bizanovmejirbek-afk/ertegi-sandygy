import type { Metadata } from "next";
import Link from "next/link";
import { AiLimits } from "@/components/teacher/AiLimits";
import { PostTestToggle } from "@/components/teacher/PostTestToggle";
import { Results } from "@/components/teacher/Results";
import { StudentTable } from "@/components/teacher/StudentTable";
import { NOT_CONNECTED } from "@/lib/env";
import { loadResults } from "./load-results";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Сынып — Ертегі сандығы" };

/** One class: code, students and results (names and secrets come from the teacher's browser only). */
export default async function ClassPage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const data = await loadResults(classId);
  return (
    <main className="mx-auto w-full max-w-[1080px] px-5 pb-20 pt-6">
      <Link href="/mugalim" className="font-ui text-base font-bold text-muted underline hover:text-ink">
        Менің сыныптарым
      </Link>
      {data ? (
        <>
          <h1 className="mt-2 font-tale text-3xl font-bold text-ink">{data.cls.name}</h1>
          <StudentTable
            classId={data.cls.id}
            className={data.cls.name}
            code={data.cls.code}
            students={data.students}
          />
          <Results classId={data.cls.id} className={data.cls.name} results={data.results} />
          <PostTestToggle classId={data.cls.id} open={data.cls.postTestOpen} />
          <AiLimits classId={data.cls.id} perStudent={data.cls.aiStudentLimit} perClass={data.cls.aiClassLimit} />
        </>
      ) : (
        <p className="mt-6 font-ui text-lg text-muted">{NOT_CONNECTED}</p>
      )}
    </main>
  );
}
