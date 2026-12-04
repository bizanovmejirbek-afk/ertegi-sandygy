"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { studentLabel } from "@/synyp/codes";
import { loadRoster, type Roster } from "@/synyp/local-roster";
import { ALERT, NO_ROSTER, NO_STORAGE, PRIMARY, SECONDARY } from "./ui";

type Props = { classId: string; className: string; code: string; count: number };

const PER_PAGE = 8;

/** Address shown on the cards: the fixed site URL if configured, else this site, without the scheme. */
function siteAddress(): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || window.location.origin).replace(/\/+$/, "");
  return `${base.replace(/^https?:\/\//, "")}/kiru`;
}

/** Printable login cards, 8 per A4 page. All data comes from this browser's roster. */
export function LoginCards({ classId, className, code, count }: Props) {
  const [roster, setRoster] = useState<Roster | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "failed">("loading");
  const [site, setSite] = useState("");

  useEffect(() => {
    setSite(siteAddress());
    let live = true;
    loadRoster(classId)
      .then((r) => {
        if (!live) return;
        setRoster(r);
        setState(r ? "ready" : "missing");
      })
      .catch(() => live && setState("failed"));
    return () => {
      live = false;
    };
  }, [classId]);

  const back = (
    <Link href={`/mugalim/${classId}`} className={SECONDARY}>
      Сынып бетіне өту
    </Link>
  );

  if (state === "loading") return null;
  if (state !== "ready" || !roster) {
    return (
      <div className="mt-6">
        {state === "failed" ? (
          <p role="alert" className={ALERT}>
            {NO_STORAGE}
          </p>
        ) : (
          <p className="font-ui text-lg font-bold text-ink">{NO_ROSTER}</p>
        )}
        <div className="mt-5 flex gap-3">{back}</div>
      </div>
    );
  }

  const numbers = Array.from({ length: count }, (_, i) => i + 1);
  const pages: number[][] = [];
  for (let i = 0; i < numbers.length; i += PER_PAGE) pages.push(numbers.slice(i, i + PER_PAGE));

  return (
    <div>
      <div className="mt-4 flex flex-wrap gap-3 print:hidden">
        <button type="button" onClick={() => window.print()} className={PRIMARY}>
          Басып шығару
        </button>
        {back}
      </div>
      {pages.map((page, p) => (
        <ul
          key={p}
          className="mt-6 grid grid-cols-2 gap-3 print:mt-0 print:h-[277mm] print:grid-rows-4 print:gap-[3mm] print:break-after-page print:last:break-after-auto"
        >
          {page.map((n) => (
            <li
              key={n}
              data-testid="login-card"
              className="flex break-inside-avoid flex-col justify-between rounded-[4px] border-2 border-dashed border-ink/60 bg-card p-4 font-ui text-ink print:h-full print:rounded-none print:p-[5mm]"
            >
              <p className="text-sm text-muted">{site}</p>
              <p className="text-base">
                Сынып коды: <span className="font-extrabold tracking-wider">{code}</span>
              </p>
              <p className="text-2xl font-extrabold">{studentLabel(className, n)}</p>
              <p className="min-h-7 border-b border-muted/40 text-lg font-bold">{roster.names[n] ?? ""}</p>
              <p className="text-base">
                Құпия сөз: <span className="text-xl font-extrabold">{roster.secrets[n] ?? "—"}</span>
              </p>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
