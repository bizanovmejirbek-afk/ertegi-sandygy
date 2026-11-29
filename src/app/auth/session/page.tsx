import type { Metadata } from "next";
import { LinkSession } from "@/components/LinkSession";
import { NOT_CONNECTED, serverEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Кіру — Ертегі сандығы", robots: { index: false } };

/** Where Supabase's default invite / reset e-mail sends the teacher (session in the URL fragment). */
export default function AuthSessionPage() {
  const env = serverEnv();
  return (
    <main className="mx-auto w-full max-w-[560px] px-5 pb-20 pt-6">
      <h1 className="font-tale text-3xl font-bold text-ink">Ертегі сандығы</h1>
      {env ? (
        <LinkSession url={env.supabaseUrl} publishableKey={env.publishableKey} />
      ) : (
        <p className="mt-6 font-ui text-lg text-muted">{NOT_CONNECTED}</p>
      )}
    </main>
  );
}
