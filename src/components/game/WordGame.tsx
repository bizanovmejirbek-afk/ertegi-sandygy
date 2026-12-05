"use client";

import { useState } from "react";
import Link from "next/link";
import { badgeTitle } from "@/content/badges";
import type { People } from "@/content/schema";
import { LOGIN_LINE, SOMETHING_WRONG } from "./GameProvider";

/** One word of GET /api/sandyq: the server already chose and shuffled its 4 Kazakh options. */
export type ChestWord = {
  lemmaId: string;
  lemma: string;
  kk: string;
  people: People;
  learned: boolean;
  options: string[];
};

type Result = {
  correct: boolean;
  rightKk: string;
  points: number;
  total: number;
  badges: string[];
};

/** `lang` of an original word, as in the tale text. */
export const LANG: Record<People, string> = {
  kz: "kk",
  uz: "uz-Cyrl",
  tt: "tt",
  kg: "ky",
};
const norm = (s: string) => s.trim().toLowerCase();

const BTN =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] px-5 py-2.5 font-ui text-[16px] font-extrabold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)]";

type Props = {
  words: ChestWord[];
  /** After each answer the server accepted (the chest marks a right word as learned). */
  onAnswer?: (lemmaId: string, correct: boolean) => void;
  /** A 401: the session ran out. */
  onLoggedOut?: () => void;
  /** Shows «Сандыққа қайту» at the end. */
  onClose?: () => void;
};

/**
 * The Word Chest game: one original word at a time, pick its Kazakh equivalent from 4 buttons.
 * The server checks every answer and decides the points; this only shows its result.
 */
export function WordGame({ words, onAnswer, onLoggedOut, onClose }: Props) {
  const [i, setI] = useState(0);
  const [result, setResult] = useState<(Result & { choice: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState(false);
  const [right, setRight] = useState(0);

  if (out) {
    return (
      <p className="font-ui text-[17px]">
        <Link href="/kiru" className="font-extrabold text-ink underline decoration-kz decoration-2 underline-offset-4 hover:decoration-ink">
          {LOGIN_LINE}
        </Link>
      </p>
    );
  }

  if (i >= words.length) {
    return (
      <div className="rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] bg-card p-5 font-ui">
        <p className="m-0 font-tale text-[22px] font-bold">{`Ойын бітті: ${right}/${words.length} дұрыс`}</p>
        {onClose && (
          <button type="button" onClick={onClose} className={`${BTN} mt-4 bg-ink text-paper hover:bg-muted`}>
            Сандыққа қайту
          </button>
        )}
      </div>
    );
  }

  const w = words[i];

  const answer = async (choice: string) => {
    if (busy || result) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/sandyq/jauap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lemmaId: w.lemmaId, choice }),
      });
      if (res.status === 200) {
        const r = (await res.json()) as Result;
        setResult({ ...r, choice });
        if (r.correct) setRight((n) => n + 1);
        onAnswer?.(w.lemmaId, r.correct);
        return;
      }
      if (res.status === 401) {
        setOut(true);
        onLoggedOut?.();
        return;
      }
      if (res.status === 409) {
        const m = ((await res.json().catch(() => null)) as { message?: unknown } | null)?.message;
        setError(typeof m === "string" && m ? m : SOMETHING_WRONG);
        return;
      }
      setError(SOMETHING_WRONG);
    } catch {
      setError(SOMETHING_WRONG);
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    setResult(null);
    setError(null);
    setI((n) => n + 1);
  };

  return (
    <div
      role="group"
      aria-label={`Сөз ${i + 1}/${words.length}`}
      className="rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] bg-card p-5 font-ui sm:p-6"
    >
      <p className="m-0 text-[14px] font-extrabold text-muted">{`${i + 1}/${words.length}`}</p>
      <p lang={LANG[w.people]} className="mt-2 mb-5 font-tale text-[40px] leading-tight font-bold text-ink">
        {w.lemma}
      </p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {w.options.map((o) => {
          const isRight = result && norm(o) === norm(result.rightKk);
          const wrongPick = result && !result.correct && o === result.choice;
          return (
            <button
              key={o}
              type="button"
              onClick={() => void answer(o)}
              disabled={busy || !!result}
              className={`${BTN} text-ink ${
                isRight
                  ? "bg-tt-soft"
                  : wrongPick
                    ? "bg-kg-soft"
                    : "bg-paper hover:bg-paper-2 disabled:cursor-default disabled:hover:bg-paper"
              }`}
            >
              {o}
            </button>
          );
        })}
      </div>

      <div aria-live="polite">
        {error && <p className="mt-4 mb-0 text-[16px] font-bold text-kg">{error}</p>}
        {result && (
          <>
            <p className={`mt-4 mb-0 text-[18px] font-extrabold ${result.correct ? "text-tt" : "text-kg"}`}>
              {result.correct ? (result.points === 2 ? "Дұрыс! +2" : "Дұрыс!") : `Дұрыс жауап: ${result.rightKk}`}
            </p>
            {result.badges.map((b) => (
              <p key={b} className="mt-1 mb-0 text-[16px] font-extrabold text-ink">
                {`Жаңа белгіше: ${badgeTitle(b)}!`}
              </p>
            ))}
          </>
        )}
      </div>

      {result && (
        <button type="button" onClick={next} className={`${BTN} mt-4 bg-ink text-paper hover:bg-muted`}>
          Келесі
        </button>
      )}
    </div>
  );
}
