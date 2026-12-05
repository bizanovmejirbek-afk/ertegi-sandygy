"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { badgeTitle } from "@/content/badges";
import { PointsToast } from "./PointsToast";

/** Shown for a 400 / 5xx / network error: never the server's raw message. */
export const SOMETHING_WRONG = "Бір нәрсе дұрыс болмады. Қайталап көр.";
export const LOGIN_LINE = "Ұпай жинау үшін сыныпқа кір.";
/** The game routes answer 409 with this line while the pre-test is due. */
export const TEST_FIRST_LINE = "Алдымен тестті тапсыр.";

export type NextTale = { slug: string; title: string };
/** "pre": logged in, but the pre-test is due, so the game is closed (reading stays). */
type Status = "loading" | "off" | "out" | "pre" | "in";
/** An answered question; rightIndex comes from the server (the page has no answer key). */
type QuizState = { id: string; firstCorrect: boolean; rightIndex: number };

/** Shape the award routes share. */
export type Award = { points: number; total: number; badges: string[]; message?: string };

type Api = <T>(url: string, body: unknown) => Promise<T | null>;

type Game = {
  slug: string;
  status: Status;
  /** Hidden-object and secret ids this child found in this tale. */
  finds: ReadonlySet<string>;
  chest: ReadonlySet<string>;
  quiz: readonly QuizState[];
  readDone: boolean;
  next: NextTale | null;
  /** POST helper: null after an error (already shown to the child) or a 401 (now logged out). */
  post: Api;
  /** Shows the points line(s) and one line per new badge. */
  award: (r: Award, lines: string[]) => void;
  say: (line: string) => void;
  markFound: (id: string) => void;
  openSecret: (toSlug: string) => void;
  markInChest: (lemmaId: string) => void;
  markRead: () => void;
  markAnswered: (q: QuizState) => void;
};

const GameContext = createContext<Game | null>(null);

/** The reader's game state; null outside a GameProvider (the word popup then shows no chest button). */
export const useGame = () => useContext(GameContext);

type Props = {
  slug: string;
  /** Secret id → the tale it opens; finds on load can switch «Келесі ертегі». */
  secrets: { id: string; toSlug: string }[];
  /** Default next tale, computed on the server: the twin, else the next tale of the catalog. */
  next: NextTale | null;
  /** Titles of the tales the secrets open. */
  secretTargets: Record<string, string>;
  children: ReactNode;
};

const EMPTY: ReadonlySet<string> = new Set();
const TOAST_MS = 3000;

/**
 * Client game layer for a static tale page: asks /api/men once. Logged out (or class section
 * off) it renders its children only, so the page stays as it was. Logged in it starts the reading
 * timer on the server and loads this tale's finds, answers and the chest. While the pre-test is
 * due it shows «Алдымен тестті тапсыр.» with a link to /test instead of the game.
 */
export function GameProvider({ slug, secrets, next, secretTargets, children }: Props) {
  const [status, setStatus] = useState<Status>("loading");
  const [finds, setFinds] = useState<ReadonlySet<string>>(EMPTY);
  const [chest, setChest] = useState<ReadonlySet<string>>(EMPTY);
  const [quiz, setQuiz] = useState<readonly QuizState[]>([]);
  const [readDone, setReadDone] = useState(false);
  const [opened, setOpened] = useState<string | null>(null);
  const [toast, setToast] = useState<{ lines: string[]; n: number }>({ lines: [], n: 0 });

  const say = useCallback((...lines: string[]) => setToast((t) => ({ lines, n: t.n + 1 })), []);
  useEffect(() => {
    if (toast.lines.length === 0) return;
    const timer = window.setTimeout(() => setToast((t) => ({ lines: [], n: t.n })), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const secretsRef = useRef(secrets);
  useEffect(() => {
    secretsRef.current = secrets;
  });

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const res = await fetch("/api/men", { cache: "no-store" });
        if (!live) return;
        if (res.status === 401) return setStatus("out");
        if (res.status !== 200) return setStatus("off");
        const me = (await res.json().catch(() => null)) as { testDue?: unknown } | null;
        if (!live) return;
        // The pre-test comes first (spec §7): no timer, no markers, no chest until it is taken.
        if (me?.testDue === "pre") return setStatus("pre");
        // Markers show only once the server has started the timer: a find before that would be a 409.
        await fetch("/api/oqu/bastau", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug }),
        }).catch(() => null);
        if (!live) return;
        setStatus("in");
        const st = await fetch(`/api/oqu?slug=${encodeURIComponent(slug)}`, { cache: "no-store" });
        if (!live) return;
        if (st.status === 401) return setStatus("out");
        if (st.status !== 200) return;
        const s = (await st.json()) as { readDone: boolean; finds: string[]; quiz: QuizState[]; chest: string[] };
        if (!live) return;
        setFinds(new Set(s.finds));
        setChest(new Set(s.chest));
        setQuiz(s.quiz);
        setReadDone(s.readDone);
        const found = secretsRef.current.find((x) => s.finds.includes(x.id));
        if (found) setOpened(found.toSlug);
      } catch {
        if (live) setStatus((st) => (st === "loading" ? "off" : st));
      }
    })();
    return () => {
      live = false;
    };
  }, [slug]);

  const post = useCallback<Api>(
    async <T,>(url: string, body: unknown): Promise<T | null> => {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (res.status === 200) return (await res.json()) as T;
        if (res.status === 401) {
          setStatus("out");
          return null;
        }
        if (res.status === 409) {
          const m = ((await res.json().catch(() => null)) as { message?: unknown } | null)?.message;
          say(typeof m === "string" && m ? m : SOMETHING_WRONG);
          return null;
        }
      } catch {
        // network error: same line as a server error
      }
      say(SOMETHING_WRONG);
      return null;
    },
    [say],
  );

  const award = useCallback(
    (r: Award, lines: string[]) => say(...lines, ...r.badges.map((b) => `Жаңа белгіше: ${badgeTitle(b)}!`)),
    [say],
  );
  const markFound = useCallback((id: string) => setFinds((s) => new Set(s).add(id)), []);
  const markInChest = useCallback((id: string) => setChest((s) => new Set(s).add(id)), []);
  const markRead = useCallback(() => setReadDone(true), []);
  const markAnswered = useCallback(
    (q: QuizState) => setQuiz((list) => (list.some((x) => x.id === q.id) ? list : [...list, q])),
    [],
  );

  const value = useMemo<Game>(
    () => ({
      slug,
      status,
      finds,
      chest,
      quiz,
      readDone,
      // A secret found here leads on to its tale; otherwise the server's default.
      next: status === "in" && opened && secretTargets[opened] ? { slug: opened, title: secretTargets[opened] } : next,
      post,
      award,
      say: (line: string) => say(line),
      markFound,
      openSecret: setOpened,
      markInChest,
      markRead,
      markAnswered,
    }),
    [slug, status, finds, chest, quiz, readDone, opened, secretTargets, next, post, award, say, markFound, markInChest, markRead, markAnswered],
  );

  return (
    <GameContext.Provider value={value}>
      {status === "pre" && (
        <p className="mt-0 mb-5 rounded-[4px] border-2 border-ink bg-gold-soft px-4 py-3 font-ui text-[16px] font-bold text-ink">
          {`${TEST_FIRST_LINE} `}
          <Link
            href="/test"
            className="inline-flex min-h-11 items-center rounded-md font-extrabold text-ink underline decoration-kz decoration-2 underline-offset-4 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            Тестке өту →
          </Link>
        </p>
      )}
      {children}
      <PointsToast lines={toast.lines} />
    </GameContext.Provider>
  );
}
