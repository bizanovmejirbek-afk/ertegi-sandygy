"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PeopleSymbol } from "@/components/PeopleSymbol";
import { LOGIN_LINE, SOMETHING_WRONG } from "./GameProvider";
import { LANG, WordGame, type ChestWord } from "./WordGame";

export const EMPTY_CHEST = "Сандық әзірге бос. Ертегі оқып, сөзді басып, «🧺 Сандыққа» батырмасын бас.";

type State =
  | { kind: "loading" }
  | { kind: "out" }
  | { kind: "error"; message: string }
  | { kind: "list"; words: ChestWord[] }
  | { kind: "play"; words: ChestWord[]; deck: ChestWord[]; round: number };

function shuffled<T>(xs: readonly T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** The /sandyq page body: the child's chest from GET /api/sandyq, and the word game. */
export function WordChest() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const res = await fetch("/api/sandyq", { cache: "no-store" });
        if (!live) return;
        if (res.status === 401) return setState({ kind: "out" });
        const body = (await res.json().catch(() => null)) as {
          words?: ChestWord[];
          message?: unknown;
        } | null;
        if (!live) return;
        if (res.status === 200 && Array.isArray(body?.words)) return setState({ kind: "list", words: body.words });
        // 503: the server's «not connected» line; anything else: the general line.
        const m = res.status === 503 && typeof body?.message === "string" ? body.message : SOMETHING_WRONG;
        setState({ kind: "error", message: m });
      } catch {
        if (live) setState({ kind: "error", message: SOMETHING_WRONG });
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  if (state.kind === "loading") return null;
  if (state.kind === "out") {
    return (
      <p className="mt-6 font-ui text-[17px]">
        <Link
          href="/kiru"
          className="rounded-md font-extrabold text-ink underline decoration-kz decoration-2 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {LOGIN_LINE}
        </Link>
      </p>
    );
  }
  if (state.kind === "error") return <p className="mt-6 font-ui text-lg text-muted">{state.message}</p>;

  if (state.kind === "play") {
    const learn = (lemmaId: string, correct: boolean) => {
      if (!correct) return;
      setState((s) =>
        s.kind === "play"
          ? {
              ...s,
              words: s.words.map((w) => (w.lemmaId === lemmaId ? { ...w, learned: true } : w)),
            }
          : s,
      );
    };
    return (
      <div className="mt-6">
        <WordGame
          key={state.round}
          words={state.deck}
          onAnswer={learn}
          onLoggedOut={() => setState({ kind: "out" })}
          onClose={() => setState({ kind: "list", words: state.words })}
        />
      </div>
    );
  }

  const { words } = state;
  if (words.length === 0) return <p className="mt-6 font-ui text-[17px] text-muted">{EMPTY_CHEST}</p>;

  return (
    <div className="mt-6 font-ui">
      <button
        type="button"
        onClick={() =>
          setState({
            kind: "play",
            words,
            deck: shuffled(words),
            round: Date.now(),
          })
        }
        className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] bg-ink px-6 py-2.5 text-[17px] font-extrabold text-paper hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)]"
      >
        Ойнау
      </button>
      <ul aria-label="Сандықтағы сөздер" className="m-0 mt-5 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
        {words.map((w) => (
          <li
            key={w.lemmaId}
            className="flex min-h-14 items-center gap-3 rounded-[4px] border-2 border-ink bg-card px-3 py-2"
          >
            <PeopleSymbol people={w.people} size={28} />
            <span className="min-w-0 flex-1">
              <span lang={LANG[w.people]} className="font-tale text-[19px] font-bold text-ink">
                {w.lemma}
              </span>
              <span className="text-muted"> — {w.kk}</span>
            </span>
            {w.learned && (
              <span role="img" aria-label="үйренілді" className="text-[18px] font-extrabold text-tt">
                ✓
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
