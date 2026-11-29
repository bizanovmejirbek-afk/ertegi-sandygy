"use client";

import { useId, useState } from "react";
import { setAiLimitsAction } from "@/app/mugalim/actions";
import { ALERT, BOX, INPUT, LABEL, NETWORK_ERROR, SECONDARY } from "./ui";

/** «Ақылды үкі» limits of one class: the teacher may only lower them (0–5 per child, 0–150 per class). */
export function AiLimits({ classId, perStudent, perClass }: { classId: string; perStudent: number; perClass: number }) {
  const [student, setStudent] = useState(String(perStudent));
  const [cls, setCls] = useState(String(perClass));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const id = useId();

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await setAiLimitsAction(classId, Number(student), Number(cls));
      setMsg("error" in r ? { ok: false, text: r.error } : { ok: true, text: "Сақталды." });
    } catch {
      setMsg({ ok: false, text: NETWORK_ERROR });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={BOX} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="m-0 font-tale text-2xl font-bold text-ink">
        Ақылды үкі
      </h2>
      <p className="mt-2 font-ui text-base text-muted">Тек азайтуға болады.</p>
      <label htmlFor={`${id}-s`} className={LABEL}>
        Бір оқушыға күніне:
      </label>
      <input id={`${id}-s`} type="number" min={0} max={5} step={1} value={student}
        onChange={(e) => setStudent(e.target.value)} className={INPUT} />
      <label htmlFor={`${id}-c`} className={LABEL}>
        Сыныпқа күніне:
      </label>
      <input id={`${id}-c`} type="number" min={0} max={150} step={1} value={cls}
        onChange={(e) => setCls(e.target.value)} className={INPUT} />
      <button type="button" onClick={save} disabled={busy} className={`${SECONDARY} mt-4`}>
        Сақтау
      </button>
      {msg &&
        (msg.ok ? (
          <p role="status" className="mt-3 font-ui text-base font-bold text-ink">{msg.text}</p>
        ) : (
          <p role="alert" className={ALERT}>{msg.text}</p>
        ))}
    </section>
  );
}
