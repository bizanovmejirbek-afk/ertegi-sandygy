"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { normalizeCode, studentLabel } from "@/synyp/codes";
import { KEYS, announceSession, local, savedName, session } from "./student-storage";

type Step = "code" | "number" | "secret" | "name";
type Cls = { code: string; name: string; count: number };

const NETWORK_ERROR = "Байланыс жоқ. Қайталап көр.";

const H2 = "font-tale text-2xl font-bold text-ink";
const INPUT =
  "mt-3 block min-h-11 w-full rounded-[4px] border-2 border-ink bg-card px-4 py-2 font-ui text-lg text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
const PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] bg-ink px-6 py-2 font-ui text-base font-bold text-paper hover:bg-muted disabled:opacity-60 active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
const SECONDARY =
  "inline-flex min-h-11 items-center justify-center rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] bg-card px-5 py-2 font-ui text-base font-bold text-ink hover:bg-paper-2 active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

async function lookup(code: string): Promise<{ ok: true; cls: Cls } | { ok: false; message: string }> {
  try {
    const res = await fetch(`/api/kiru/synyp?code=${encodeURIComponent(code)}`);
    const data = await res.json();
    if (res.ok) return { ok: true, cls: { code, name: data.name, count: data.studentCount } };
    return { ok: false, message: typeof data.message === "string" ? data.message : NETWORK_ERROR };
  } catch {
    return { ok: false, message: NETWORK_ERROR };
  }
}

/** True when GET /api/test says a pre- or post-test is due; any failure means «go home». */
async function testDueNow(): Promise<boolean> {
  try {
    const res = await fetch("/api/test");
    if (!res.ok) return false;
    const due = ((await res.json()) as { due?: unknown }).due;
    return due === "pre" || due === "post";
  } catch {
    return false;
  }
}

/** Student login: class code → number → secret word → (first time) the child's name, kept in this browser only. */
export function LoginForm() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("code");
  const [code, setCode] = useState("");
  const [cls, setCls] = useState<Cls | null>(null);
  const [number, setNumber] = useState(0);
  const [secret, setSecret] = useState("");
  const [name, setName] = useState("");
  /** Label the server gave on login: the name is saved for this label only. */
  const [loggedLabel, setLoggedLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);

  // Remembered device: class code and number are known, the child types only the secret word.
  useEffect(() => {
    const savedCode = local.get(KEYS.code);
    const savedNumber = Number(local.get(KEYS.number));
    if (!savedCode || !Number.isInteger(savedNumber) || savedNumber < 1) return;
    setCode(savedCode);
    setNumber(savedNumber);
    setStep("secret");
    let live = true;
    lookup(savedCode).then((r) => {
      if (!live) return;
      if (r.ok && savedNumber <= r.cls.count) setCls(r.cls);
      else if (!r.ok) {
        setStep("code");
        setError(r.message);
      } else setStep("code");
    });
    return () => {
      live = false;
    };
  }, []);

  // Move focus to the new step (not on the first render).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    boxRef.current?.querySelector<HTMLElement>("[data-focus]")?.focus();
  }, [step]);

  const go = (s: Step) => {
    setError(null);
    setStep(s);
  };

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = normalizeCode(code);
    if (!c || busy) return;
    setBusy(true);
    const r = await lookup(c);
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setCode(c);
    setCls(r.cls);
    go("number");
  };

  const submitSecret = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secret.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/kiru", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, number, secret }),
      });
      const data = await res.json();
      if (res.ok && data.ok === true) {
        local.set(KEYS.code, code);
        local.set(KEYS.number, String(number));
        // The child has just proved who they are: no «Сен …-сің бе?» in this browser session.
        session.set(KEYS.checked, "1");
        setSecret("");
        const l = typeof data.label === "string" ? data.label : "";
        setLoggedLabel(l);
        setName(savedName.get(l) ?? "");
        announceSession();
        go("name");
      } else {
        setSecret("");
        setError(typeof data.message === "string" && res.status !== 400 ? data.message : NETWORK_ERROR);
      }
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  };

  const submitName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const n = name.trim().slice(0, 40);
    if (n && loggedLabel) savedName.set(loggedLabel, n);
    else savedName.clear();
    announceSession();
    // The pre-test is required on the first login (spec §7); the post-test once the teacher opens it.
    setBusy(true);
    router.push((await testDueNow()) ? "/test" : "/");
  };

  const label = cls ? studentLabel(cls.name, number) : null;
  const alert = error ? (
    <p role="alert" className="mt-3 font-ui text-base font-bold text-kg">
      {error}
    </p>
  ) : null;

  return (
    <div ref={boxRef} className="mt-6 rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] bg-card p-6">
      {step === "code" && (
        <form onSubmit={submitCode}>
          <h2 className={H2}>
            <label htmlFor="kiru-code">Сынып коды</label>
          </h2>
          <input
            id="kiru-code"
            data-focus
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={40}
            required
            aria-describedby="kiru-code-hint"
            className={`${INPUT} uppercase`}
          />
          <p id="kiru-code-hint" className="mt-2 font-ui text-base text-muted">
            Латын әріптерімен, мысалы ANAR-5B. Кодты мұғалімнен сұра.
          </p>
          {alert}
          <div className="mt-5 flex gap-3">
            <button type="submit" disabled={busy} className={PRIMARY}>
              Әрі қарай
            </button>
          </div>
        </form>
      )}

      {step === "number" && cls && (
        <div>
          <h2 className={H2} tabIndex={-1} data-focus>
            Нөміріңді таңда
          </h2>
          <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2">
            {Array.from({ length: cls.count }, (_, i) => i + 1).map((n) => (
              <li key={n}>
                <button
                  type="button"
                  onClick={() => {
                    setNumber(n);
                    go("secret");
                  }}
                  className={`${SECONDARY} w-full`}
                >
                  {studentLabel(cls.name, n)}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex gap-3">
            <button type="button" onClick={() => go("code")} className={SECONDARY}>
              Артқа
            </button>
          </div>
        </div>
      )}

      {step === "secret" && (
        <form onSubmit={submitSecret}>
          <h2 className={H2}>
            <label htmlFor="kiru-secret">Құпия сөз</label>
          </h2>
          {label && <p className="mt-1 font-ui text-lg font-bold text-muted">{label}</p>}
          <input
            id="kiru-secret"
            data-focus
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={60}
            required
            className={INPUT}
          />
          {alert}
          <div className="mt-5 flex gap-3">
            <button type="button" onClick={() => go(cls ? "number" : "code")} className={SECONDARY}>
              Артқа
            </button>
            <button type="submit" disabled={busy} className={PRIMARY}>
              Кіру
            </button>
          </div>
        </form>
      )}

      {step === "name" && (
        <form onSubmit={submitName}>
          <h2 className={H2}>
            <label htmlFor="kiru-name">Атың кім?</label>
          </h2>
          <input
            id="kiru-name"
            data-focus
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
            maxLength={40}
            className={INPUT}
          />
          <div className="mt-5 flex gap-3">
            <button type="submit" disabled={busy} className={PRIMARY}>
              Сақтау
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
