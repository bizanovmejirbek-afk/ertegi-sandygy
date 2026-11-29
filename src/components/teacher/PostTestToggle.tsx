"use client";

import { useState } from "react";
import { setPostTestAction } from "@/app/mugalim/actions";
import { ALERT, NETWORK_ERROR, SECONDARY } from "./ui";

/** The class's post-test (spec §7): closed until the teacher opens it here. */
export function PostTestToggle({ classId, open: initial }: { classId: string; open: boolean }) {
  const [open, setOpen] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await setPostTestAction(classId, !open);
      if ("error" in res) setError(res.error);
      else setOpen(res.open);
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-6 rounded-2xl border border-gold/30 bg-paper p-6 shadow-sm">
      <p className="font-ui text-lg font-bold text-ink">{open ? "Соңғы тест ашық." : "Соңғы тест жабық."}</p>
      <button type="button" onClick={toggle} disabled={busy} className={`${SECONDARY} mt-3`}>
        {open ? "Соңғы тестті жабу" : "Соңғы тестті ашу"}
      </button>
      {error && (
        <p role="alert" className={ALERT}>
          {error}
        </p>
      )}
    </section>
  );
}
