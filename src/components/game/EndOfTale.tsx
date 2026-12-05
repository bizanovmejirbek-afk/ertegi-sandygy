"use client";

import { useState } from "react";
import Link from "next/link";
import type { QuizItem } from "@/content/schema";

/** A question as the static page carries it: no answer key (it comes from the server once answered). */
export type QuizShown = Omit<QuizItem, "answer">;
import { LOGIN_LINE, useGame, type Award } from "./GameProvider";
import { Uki } from "./Uki";

const BTN =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] px-5 py-2.5 font-ui text-[16px] font-extrabold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)]";
const LINK =
  "inline-flex min-h-11 items-center rounded-md py-1 font-ui text-[17px] font-extrabold text-ink underline decoration-kz decoration-2 underline-offset-4 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

/**
 * Under the tale: «Оқып болдым», then (once the server counts the tale as read) the questions,
 * the word-chest link and «Келесі ертегі». Logged out: a quiet line with a link to /kiru (and the next tale).
 */
export function EndOfTale({ quiz }: { quiz: QuizShown[] }) {
  const game = useGame();
  const [busy, setBusy] = useState(false);
  if (!game) return null;
  const { status, next } = game;
  const showQuiz = status === "in" && game.readDone && quiz.length > 0;

  const finish = async () => {
    if (busy) return;
    setBusy(true);
    const r = await game.post<Award>("/api/oqu/bitti", { slug: game.slug });
    setBusy(false);
    if (!r) return;
    if (r.message) {
      game.award(r, [r.message]);
      return;
    }
    game.markRead();
    game.award(r, r.points > 0 ? [`+${r.points} ұпай!`] : []);
  };

  return (
    <section aria-label="Ертегінің соңы" className="mt-8 border-t-2 border-ink pt-6 font-ui">
      {status === "out" && (
        <p className="m-0 text-[15px] text-muted">
          <Link
            href="/kiru"
            className="rounded-md font-bold text-muted underline underline-offset-4 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {LOGIN_LINE}
          </Link>
        </p>
      )}

      {status === "in" && !game.readDone && (
        <button
          type="button"
          onClick={finish}
          disabled={busy}
          className={`${BTN} bg-ink text-paper hover:bg-muted disabled:opacity-60`}
        >
          Оқып болдым
        </button>
      )}

      {showQuiz && (
        <div className="mt-6 flex flex-col gap-4">
          {quiz.map((q, i) => (
            <Question key={q.id} item={q} n={i + 1} of={quiz.length} />
          ))}
        </div>
      )}

      {status === "in" && <Uki slug={game.slug} readDone={game.readDone} />}

      {status === "in" && (
        <p className="mt-6 mb-0">
          <Link href="/sandyq" className={LINK}>
            Сөздерді сандықта ойна →
          </Link>
        </p>
      )}

      {next && (
        <p className="mt-3 mb-0">
          <Link href={`/ertegi/${next.slug}`} className={LINK}>
            {`Келесі ертегі: ${next.title} →`}
          </Link>
        </p>
      )}
    </section>
  );
}

type Answered = { correct: boolean; choice: number | null; rightIndex: number };

function Question({ item, n, of }: { item: QuizShown; n: number; of: number }) {
  const game = useGame()!;
  const [mine, setMine] = useState<Answered | null>(null);
  const [busy, setBusy] = useState(false);
  const earlier = game.quiz.find((x) => x.id === item.id);
  const done: Answered | null =
    mine ?? (earlier ? { correct: earlier.firstCorrect, choice: null, rightIndex: earlier.rightIndex } : null);
  const rightText = done ? item.options[done.rightIndex] : undefined;
  const titleId = `quiz-${item.id}`;

  const answer = async (choice: number) => {
    if (done || busy) return;
    setBusy(true);
    const r = await game.post<Award & { correct: boolean; rightIndex: number }>("/api/tapsyrma", {
      slug: game.slug,
      id: item.id,
      choice,
    });
    setBusy(false);
    if (!r) return;
    setMine({ correct: r.correct, choice, rightIndex: r.rightIndex });
    game.markAnswered({ id: item.id, firstCorrect: r.correct, rightIndex: r.rightIndex });
    if (r.points > 0 || r.badges.length) game.award(r, r.points > 0 ? [`+${r.points} ұпай!`] : []);
  };

  return (
    <div role="group" aria-labelledby={titleId} className="rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] bg-card p-4 sm:p-5">
      <h3 id={titleId} className="m-0 text-[14px] font-extrabold text-muted">
        {`Сұрақ ${n}/${of}`}
      </h3>
      <p className="mt-1 mb-3 font-tale text-[19px] leading-snug font-bold">{item.q}</p>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {item.options.map((o, i) => {
          const right = done && i === done.rightIndex;
          const wrongPick = done && done.choice === i && !done.correct;
          return (
            <button
              key={i}
              type="button"
              onClick={() => void answer(i)}
              disabled={!!done || busy}
              className={`${BTN} min-h-11 text-left text-ink ${
                right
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
      {done && (
        <p className={`mt-3 mb-0 text-[16px] font-extrabold ${done.correct ? "text-tt" : "text-kg"}`}>
          {done.correct ? "Дұрыс!" : rightText !== undefined ? `Дұрыс жауап: ${rightText}` : null}
        </p>
      )}
    </div>
  );
}
