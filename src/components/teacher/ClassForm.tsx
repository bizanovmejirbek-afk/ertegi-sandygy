"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClassAction, type Secret } from "@/app/mugalim/actions";
import { studentLabel } from "@/synyp/codes";
import { saveRoster } from "@/synyp/local-roster";
import { ALERT, BOX, INPUT, LABEL, NETWORK_ERROR, NO_STORAGE, PRIMARY } from "./ui";

type Unsaved = { classId: string; className: string; secrets: Secret[] };

/** «Жаңа сынып»: the server makes the class; the plain secrets go straight into this browser's roster. */
export function ClassForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [count, setCount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Roster could not be saved: show the secrets once so they are not lost. */
  const [unsaved, setUnsaved] = useState<Unsaved | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    // busy stays true after a class is created: a second click must not open a second class.
    try {
      const res = await createClassAction(name, Number(count));
      if ("error" in res) {
        setError(res.error);
        setBusy(false);
        return;
      }
      const className = name.trim();
      const secrets: Record<number, string> = {};
      for (const s of res.secrets) secrets[s.number] = s.secret;
      try {
        await saveRoster({
          classId: res.classId, className, code: res.code, names: {}, secrets,
          savedAt: new Date().toISOString(),
        });
      } catch {
        setUnsaved({ classId: res.classId, className, secrets: res.secrets });
        return;
      }
      router.push(`/mugalim/${res.classId}`);
    } catch {
      setError(NETWORK_ERROR);
      setBusy(false);
    }
  };

  if (unsaved) {
    return (
      <div className={BOX}>
        <p role="alert" className="font-ui text-base font-bold text-kg">
          {NO_STORAGE}
        </p>
        <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-2 font-ui text-lg text-ink">
          {unsaved.secrets.map((s) => (
            <li key={s.number}>
              <span className="font-bold">{studentLabel(unsaved.className, s.number)}</span> — {s.secret}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex gap-3">
          <Link href={`/mugalim/${unsaved.classId}`} className={PRIMARY}>
            Сынып бетіне өту
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className={BOX}>
      <h2 className="font-tale text-2xl font-bold text-ink">Жаңа сынып</h2>
      <label htmlFor="c-name" className={LABEL}>
        Сынып аты
      </label>
      <input
        id="c-name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="5Б"
        maxLength={10}
        autoComplete="off"
        required
        className={INPUT}
      />
      <label htmlFor="c-count" className={LABEL}>
        Оқушылар саны
      </label>
      <input
        id="c-count"
        type="number"
        inputMode="numeric"
        min={1}
        max={40}
        step={1}
        value={count}
        onChange={(e) => setCount(e.target.value)}
        required
        className={`${INPUT} max-w-40`}
      />
      {error && (
        <p role="alert" className={ALERT}>
          {error}
        </p>
      )}
      <div className="mt-5 flex gap-3">
        <button type="submit" disabled={busy} className={PRIMARY}>
          Сынып ашу
        </button>
      </div>
    </form>
  );
}
