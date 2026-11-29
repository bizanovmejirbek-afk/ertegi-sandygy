"use client";

import { useEffect, useState } from "react";
import { studentLabel, translitClassName } from "@/synyp/codes";
import { loadRoster } from "@/synyp/local-roster";
import {
  averages, formatMean, resultsCsv, scoreText, type StudentResult, type TestAverage,
} from "./results-csv";
import { BOX, SECONDARY } from "./ui";

type Props = {
  classId: string;
  className: string;
  /** Server rows by number only; names are joined here from this browser's roster. */
  results: StudentResult[];
};

const NOTE = "Тест сыныптың өз нәтижесін өлшейді, бақылау тобы жоқ.";
const DASH = "—";
const TH = "py-2 pr-3";
const TD = "py-2 pr-3 whitespace-nowrap";

const pct = (a: TestAverage) => (a ? `${a.percent}%` : DASH);

/** Two bars: the class's average pre-test % and post-test %. */
function TestChart({ pre, post }: { pre: TestAverage; post: TestAverage }) {
  const base = 170;
  const maxH = 130;
  const bars = [
    { label: "Алдын", avg: pre, x: 60, fill: "fill-muted" },
    { label: "Соңынан", avg: post, x: 190, fill: "fill-gold" },
  ];
  return (
    <svg
      role="img"
      aria-label={`Алдын: ${pct(pre)}, Соңынан: ${pct(post)}`}
      viewBox="0 0 320 225"
      className="mt-4 h-auto w-full max-w-[360px] font-ui"
    >
      <line x1="30" x2="290" y1={base} y2={base} className="stroke-muted" strokeWidth="2" />
      {bars.map((b) => {
        const h = b.avg ? (b.avg.percent / 100) * maxH : 0;
        return (
          <g key={b.label}>
            <rect x={b.x} y={base - h} width="70" height={h} rx="6" className={b.fill} />
            <text x={b.x + 35} y={base - h - 8} textAnchor="middle" className="fill-ink text-[16px] font-bold">
              {pct(b.avg)}
            </text>
            <text x={b.x + 35} y={base + 22} textAnchor="middle" className="fill-ink text-[16px] font-bold">
              {b.label}
            </text>
            <text x={b.x + 35} y={base + 44} textAnchor="middle" className="fill-muted text-[14px]">
              {`${b.avg?.count ?? 0} оқушы`}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Class results (spec §7, §9): table, averages, pre/post chart and a CSV built in the browser. */
export function Results({ classId, className, results }: Props) {
  // The roster only adds names: results never wait for it, and a failed read just leaves labels.
  const [names, setNames] = useState<Record<number, string>>({});

  useEffect(() => {
    let live = true;
    loadRoster(classId).then(
      (r) => {
        if (live && r) setNames(r.names);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [classId]);

  const avg = averages(results);

  const download = () => {
    const csv = resultsCsv(className, results, names);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `natije-${translitClassName(className)}.csv`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className={BOX}>
      <h2 className="font-tale text-2xl font-bold text-ink">Нәтижелер</h2>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse font-ui text-base text-ink">
          <thead>
            <tr className="border-b border-muted/40 text-left text-muted">
              <th scope="col" className={TH}>Оқушы</th>
              <th scope="col" className={TH}>Оқыған ертегі</th>
              <th scope="col" className={TH}>Ұпай</th>
              <th scope="col" className={TH}>Сөз сандығы</th>
              <th scope="col" className={TH}>Алдын</th>
              <th scope="col" className={TH}>Соңынан</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.number} className="border-b border-muted/20">
                <td className={`${TD} font-bold`}>{names[r.number] || studentLabel(className, r.number)}</td>
                <td className={TD}>{r.talesRead}</td>
                <td className={TD}>{r.points}</td>
                <td className={TD}>{r.words}</td>
                <td className={TD}>{scoreText(r.pre) || DASH}</td>
                <td className={TD}>{scoreText(r.post) || DASH}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-muted/40 font-bold">
              <th scope="row" className={`${TH} text-left`}>Сынып орташасы</th>
              <td className={TD}>{formatMean(avg.talesRead)}</td>
              <td className={TD}>{formatMean(avg.points)}</td>
              <td className={TD}>{formatMean(avg.words)}</td>
              <td className={TD}>{pct(avg.pre)}</td>
              <td className={TD}>{pct(avg.post)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <TestChart pre={avg.pre} post={avg.post} />
      <p className="mt-2 font-ui text-base text-muted">{NOTE}</p>

      <button type="button" onClick={download} className={`${SECONDARY} mt-4`}>
        Excel/CSV файлына жүктеу
      </button>
    </section>
  );
}
