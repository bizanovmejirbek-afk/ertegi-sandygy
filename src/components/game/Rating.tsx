"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BADGES, BADGE_RULES, badgeTitle, type BadgeId } from "@/content/badges";
import { savedName } from "@/components/student-storage";
import { LOGIN_LINE, SOMETHING_WRONG } from "./GameProvider";

type Period = "week" | "all";
type Entry = { label: string; points: number; badges: string[] };
type Board = { me: { label: string; points: number; place: number }; top: Entry[] };
type Men = { badges: string[]; secrets: { toSlug: string; title: string }[] };
type Load<T> = { kind: "loading" } | { kind: "out" } | { kind: "error"; message: string } | { kind: "ok"; data: T };

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
const EMPTY_SECRETS = "Әзірге құпия табылған жоқ.";

/** One GET of the class API: 401 → «out», 503 → the server's line, other failures → the general line. */
async function load<T>(url: string, ok: (b: unknown) => T | null): Promise<Load<T>> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (res.status === 401) return { kind: "out" };
    const body = (await res.json().catch(() => null)) as { message?: unknown } | null;
    if (res.status === 200) {
      const data = ok(body);
      if (data) return { kind: "ok", data };
    }
    const m = res.status === 503 && typeof body?.message === "string" ? body.message : SOMETHING_WRONG;
    return { kind: "error", message: m };
  } catch {
    return { kind: "error", message: SOMETHING_WRONG };
  }
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

function asBoard(b: unknown): Board | null {
  const r = b as { me?: Board["me"]; top?: unknown } | null;
  if (!r?.me || typeof r.me.label !== "string" || !Array.isArray(r.top)) return null;
  const top = r.top.map((e: Entry) => ({ label: String(e.label), points: Number(e.points), badges: strings(e.badges) }));
  return { me: r.me, top };
}

function asMen(b: unknown): Men | null {
  const r = b as { badges?: unknown; secrets?: unknown } | null;
  if (!r) return null;
  const secrets = Array.isArray(r.secrets)
    ? r.secrets.filter((s): s is Men["secrets"][number] => typeof s?.toSlug === "string" && typeof s?.title === "string")
    : [];
  return { badges: strings(r.badges), secrets };
}

/** The /synyp page body: class rating (week / all), own badges and found secrets. */
export function Rating() {
  const [period, setPeriod] = useState<Period>("week");
  const [board, setBoard] = useState<Load<Board>>({ kind: "loading" });
  const [men, setMen] = useState<Load<Men>>({ kind: "loading" });

  useEffect(() => {
    let live = true;
    void load("/api/synyp/men", asMen).then((r) => {
      if (live) setMen(r);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    void load(`/api/reiting?period=${period}`, asBoard).then((r) => {
      if (live) setBoard(r);
    });
    return () => {
      live = false;
    };
  }, [period]);

  if (board.kind === "loading" && men.kind === "loading") return null;
  if (board.kind === "out" || men.kind === "out") {
    return (
      <p className="mt-6 font-ui text-[17px]">
        <Link href="/kiru" className={`rounded-md font-extrabold text-ink underline decoration-kz decoration-2 underline-offset-4 ${FOCUS}`}>
          {LOGIN_LINE}
        </Link>
      </p>
    );
  }

  /** The saved name only on the child's own row; everyone else is a label. */
  const textOf = (label: string, own: string) => {
    if (label !== own) return label;
    const n = savedName.get(label);
    return n ? `${n} (${label})` : label;
  };

  return (
    <div className="mt-6 space-y-10 font-ui">
      <section aria-labelledby="top-h">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="top-h" className="font-tale text-2xl font-bold text-ink">
            ТОП-10
          </h2>
          <div role="group" aria-label="Кезең" className="flex gap-2">
            {(["week", "all"] as const).map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={period === p}
                onClick={() => setPeriod(p)}
                className={`min-h-11 cursor-pointer rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] px-4 font-extrabold ${FOCUS} active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)] ${
                  period === p ? "bg-ink text-paper" : "bg-card text-ink hover:bg-paper-2"
                }`}
              >
                {p === "week" ? "Осы апта" : "Барлығы"}
              </button>
            ))}
          </div>
        </div>
        {board.kind === "error" && <p className="mt-4 text-lg text-muted">{board.message}</p>}
        {board.kind === "ok" && (
          <>
            <p className="mt-4 text-lg font-extrabold text-ink">{`Менің орным: ${board.data.me.place}`}</p>
            <ol className="mt-3 space-y-2" aria-label="ТОП-10">
              {board.data.top.map((e, i) => (
                <Row
                  key={e.label}
                  place={i + 1}
                  entry={e}
                  text={textOf(e.label, board.data.me.label)}
                  own={e.label === board.data.me.label}
                />
              ))}
            </ol>
            {board.data.me.place > board.data.top.length && (
              <ol start={board.data.me.place} className="mt-2" aria-label="Менің қатарым">
                <Row
                  place={board.data.me.place}
                  entry={{ label: board.data.me.label, points: board.data.me.points, badges: [] }}
                  text={textOf(board.data.me.label, board.data.me.label)}
                  own
                />
              </ol>
            )}
          </>
        )}
      </section>

      <section aria-labelledby="badges-h">
        <h2 id="badges-h" className="font-tale text-2xl font-bold text-ink">
          Менің белгішелерім
        </h2>
        {men.kind === "error" && <p className="mt-4 text-lg text-muted">{men.message}</p>}
        {men.kind === "ok" && (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {(Object.keys(BADGES) as BadgeId[]).map((id) => {
              const got = men.data.badges.includes(id);
              return (
                <li
                  key={id}
                  data-earned={got}
                  className={`rounded-[4px] border-2 p-4 ${
                    got ? "border-ink bg-gold-soft text-ink" : "border-ink/20 bg-paper-2 text-muted opacity-70"
                  }`}
                >
                  <p className="font-extrabold">{`${got ? "🏅 " : ""}${badgeTitle(id)}`}</p>
                  {!got && <p className="mt-1 text-sm">{BADGE_RULES[id]}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="secrets-h">
        <h2 id="secrets-h" className="font-tale text-2xl font-bold text-ink">
          Құпия кітабым
        </h2>
        {men.kind === "error" && <p className="mt-4 text-lg text-muted">{men.message}</p>}
        {men.kind === "ok" &&
          (men.data.secrets.length === 0 ? (
            <p className="mt-4 text-lg text-muted">{EMPTY_SECRETS}</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {men.data.secrets.map((s) => (
                <li key={s.toSlug}>
                  <Link
                    href={`/ertegi/${s.toSlug}`}
                    className={`inline-flex min-h-11 items-center rounded-md font-extrabold text-ink underline decoration-kz decoration-2 underline-offset-4 ${FOCUS}`}
                  >
                    {s.title}
                  </Link>
                </li>
              ))}
            </ul>
          ))}
      </section>
    </div>
  );
}

function Row({ place, entry, text, own }: { place: number; entry: Entry; text: string; own: boolean }) {
  return (
    <li
      aria-current={own ? "true" : undefined}
      className={`flex flex-wrap items-center gap-x-3 rounded-[4px] border-2 px-4 py-2 ${
        own ? "border-ink bg-gold-soft" : "border-ink/20 bg-paper-2"
      }`}
    >
      <span className="w-8 font-extrabold text-muted">{place}</span>
      <span className="flex-1 font-extrabold text-ink">{text}</span>
      <span className="text-ink">{`${entry.points} ұпай`}</span>
      {entry.badges.length > 0 && (
        <span className="basis-full pl-11 text-sm text-muted">{entry.badges.map(badgeTitle).join(" · ")}</span>
      )}
    </li>
  );
}
