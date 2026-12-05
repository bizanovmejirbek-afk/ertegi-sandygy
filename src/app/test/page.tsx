import type { Metadata } from "next";
import { TestRunner } from "@/components/game/TestRunner";
import { NO_INDEX } from "@/lib/site";

export const metadata: Metadata = { title: "Тест — Ертегі сандығы", robots: NO_INDEX };

/** Static shell; the due test loads on the client from /api/test (session cookie). */
export default function TestPage() {
  return (
    <main className="mx-auto w-full max-w-[720px] px-5 pb-20 pt-6">
      <h1 className="font-tale text-3xl font-bold text-ink">Тест</h1>
      <TestRunner />
    </main>
  );
}
