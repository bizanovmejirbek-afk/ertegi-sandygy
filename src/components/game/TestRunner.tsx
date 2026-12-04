"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LOGIN_LINE, SOMETHING_WRONG } from "./GameProvider";

/** One question of GET /api/test: the server already shuffled questions and options, no answer. */
type Shown = { id: string; text: string; options: string[] };
type Due = { kind: "pre" | "post"; questions: Shown[]; token: string };

type State =
  | { s: "loading" }
  | { s: "out" }
  | { s: "none" }
  | { s: "error" }
  | ({ s: "run" } & Due)
  | { s: "done" };

export const INTRO = "Бұл тест ұпай бермейді. Білетініңді белгіле.";
export const THANKS = "Рақмет! Тест аяқталды.";
export const NOTHING_DUE = "Қазір тапсыратын тест жоқ.";

const BTN =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] px-5 py-2.5 font-ui text-[16px] font-extrabold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)]";

/** «Өзбекше *сув* қазақша қалай?» → the starred word in bold, without the asterisks. */
function QuestionText({ text }: { text: string }) {
  return (
    <>
      {text.split(/\*([^*]+)\*/).map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : part))}
    </>
  );
}

function parseDue(data: unknown): Due | null {
  if (typeof data !== "object" || data === null) return null;
  const d = data as Record<string, unknown>;
  if ((d.due !== "pre" && d.due !== "post") || typeof d.token !== "string" || !Array.isArray(d.questions)) return null;
  return { kind: d.due, token: d.token, questions: d.questions as Shown[] };
}

/**
 * The pre/post test: one question per screen, «Келесі» to go on; the answers go to the server once,
 * after the last question. The child never sees a score. Leaving early saves nothing.
 */
export function TestRunner() {
  const [state, setState] = useState<State>({ s: "loading" });
  const [i, setI] = useState(0);
  const [choices, setChoices] = useState<number[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const groupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const res = await fetch("/api/test");
        if (!live) return;
        if (res.status === 401) return setState({ s: "out" });
        if (!res.ok) return setState({ s: "error" });
        const data = (await res.json()) as { due?: unknown };
        if (!live) return;
        if (data.due === null) return setState({ s: "none" });
        const due = parseDue(data);
        setState(due && due.questions.length > 0 ? { s: "run", ...due } : { s: "error" });
      } catch {
        if (live) setState({ s: "error" });
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  // A new question: move focus to it (not on the first one, the page has just loaded).
  useEffect(() => {
    if (i > 0) groupRef.current?.focus();
  }, [i]);

  if (state.s === "loading") return null;
  if (state.s === "out") {
    return (
      <p className="mt-6 font-ui text-[17px]">
        <Link href="/kiru" className="font-extrabold text-ink underline decoration-kz decoration-2 underline-offset-4 hover:decoration-ink">
          {LOGIN_LINE}
        </Link>
      </p>
    );
  }
  if (state.s === "none") return <p className="mt-6 font-ui text-[17px] text-ink">{NOTHING_DUE}</p>;
  if (state.s === "error") return <p className="mt-6 font-ui text-[17px] font-bold text-kg">{SOMETHING_WRONG}</p>;
  if (state.s === "done") {
    return (
      <>
        <p className="mt-6 font-tale text-[24px] font-bold text-ink">{THANKS}</p>
        <p className="mt-4 mb-0">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-md py-1 font-ui text-[17px] font-extrabold text-ink underline decoration-kz decoration-2 underline-offset-4 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            Ертегілерге →
          </Link>
        </p>
      </>
    );
  }

  const { questions, kind, token } = state;
  const total = questions.length;
  const q = questions[i];
  const progress = `Сұрақ ${i + 1}/${total}`;

  const submit = async (all: number[]) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, token, choices: all }),
      });
      if (res.ok) return setState({ s: "done" });
      if (res.status === 401) return setState({ s: "out" });
      const m = res.status === 409 ? ((await res.json().catch(() => null)) as { message?: unknown } | null)?.message : null;
      setError(typeof m === "string" && m ? m : SOMETHING_WRONG);
    } catch {
      setError(SOMETHING_WRONG);
    } finally {
      setBusy(false);
    }
  };

  const onNext = () => {
    if (picked === null || busy) return;
    const all = [...choices.slice(0, i), picked];
    if (i + 1 < total) {
      setChoices(all);
      setPicked(null);
      setI(i + 1);
      return;
    }
    setChoices(all);
    void submit(all);
  };

  return (
    <>
      <p className="mt-3 font-ui text-[17px] text-muted">{INTRO}</p>
      <div
        ref={groupRef}
        role="group"
        aria-label={progress}
        tabIndex={-1}
        className="mt-5 rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] bg-card p-5 font-ui focus-visible:outline-2 focus-visible:outline-focus sm:p-6"
      >
        <p className="m-0 text-[14px] font-extrabold text-muted">{progress}</p>
        <p className="mt-2 mb-5 font-tale text-[26px] leading-snug text-ink">
          <QuestionText text={q.text} />
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {q.options.map((o, p) => (
            <button
              key={`${q.id}-${p}`}
              type="button"
              aria-pressed={picked === p}
              onClick={() => setPicked(p)}
              disabled={busy}
              className={`${BTN} text-ink ${
                picked === p ? "bg-kz-soft" : "bg-paper hover:bg-paper-2"
              }`}
            >
              {o}
            </button>
          ))}
        </div>
        <div aria-live="polite">{error && <p className="mt-4 mb-0 text-[16px] font-bold text-kg">{error}</p>}</div>
        <button
          type="button"
          onClick={onNext}
          disabled={picked === null || busy}
          className={`${BTN} mt-5 bg-ink text-paper hover:bg-muted disabled:cursor-default disabled:opacity-50`}
        >
          Келесі
        </button>
      </div>
    </>
  );
}
