import type { Metadata } from "next";
import { LoginForm } from "@/components/LoginForm";
import { NOT_CONNECTED } from "@/lib/env";
import { getStore } from "@/synyp/get-store";
import { sessionSecret } from "@/synyp/session";
import { NO_INDEX } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Кіру — Ертегі сандығы", robots: NO_INDEX };

/** Student login. Without a configured class section it only says so. */
export default function KiruPage() {
  const ready = getStore() !== null && sessionSecret() !== null;
  return (
    <main className="mx-auto w-full max-w-[560px] px-5 pb-20 pt-6">
      <h1 className="font-tale text-3xl font-bold text-ink">Кіру</h1>
      {ready ? <LoginForm /> : <p className="mt-6 font-ui text-lg text-muted">{NOT_CONNECTED}</p>}
    </main>
  );
}
