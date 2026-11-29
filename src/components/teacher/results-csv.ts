// Teacher results: types, averages and the CSV file (built in the browser, names from the roster).
// Pure code: safe on the client and the server.
import { studentLabel } from "@/synyp/codes";

export type Score = { score: number; total: number };

/** One student's results as the server sends them: number only, never a name. */
export type StudentResult = {
  number: number;
  talesRead: number;
  points: number;
  words: number;
  pre?: Score;
  post?: Score;
};

export type TestAverage = { percent: number; count: number } | null;

export type Averages = { talesRead: number; points: number; words: number; pre: TestAverage; post: TestAverage };

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function testAverage(scores: (Score | undefined)[]): TestAverage {
  const taken = scores.filter((s): s is Score => s !== undefined && s.total > 0);
  if (taken.length === 0) return null;
  return { percent: Math.round(mean(taken.map((s) => (s.score / s.total) * 100))), count: taken.length };
}

export function averages(results: StudentResult[]): Averages {
  return {
    talesRead: mean(results.map((r) => r.talesRead)),
    points: mean(results.map((r) => r.points)),
    words: mean(results.map((r) => r.words)),
    pre: testAverage(results.map((r) => r.pre)),
    post: testAverage(results.map((r) => r.post)),
  };
}

/** One decimal with a comma (Kazakh style), no trailing ",0". */
export function formatMean(x: number): string {
  return (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, "").replace(".", ",");
}

export const scoreText = (s: Score | undefined): string => (s ? `${s.score}/${s.total}` : "");

/** UTF-8 byte order mark: Excel then reads the file as UTF-8 (Kazakh letters). */
const BOM = String.fromCharCode(0xfeff);

export const CSV_HEADER = [
  "Оқушы", "Нөмір", "Оқыған ертегі", "Ұпай", "Сөз сандығы", "Алдын", "Соңынан", "Сұрақ саны",
];

const csvCell = (v: string): string => (/[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** A typed name that Excel would run as a formula (=, +, -, @, tab, CR) is kept as text with a leading '. */
const safeText = (v: string): string => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

/**
 * Excel-friendly CSV: UTF-8 BOM, `;` separator, CRLF. Names come only from the browser's roster.
 * Test columns hold plain numbers (a «4/10» cell would turn into a date in Excel): the score in
 * «Алдын»/«Соңынан» and the number of questions in «Сұрақ саны».
 */
export function resultsCsv(className: string, results: StudentResult[], names: Record<number, string>): string {
  const lines = [CSV_HEADER, ...results.map((r) => [
    safeText(names[r.number] ?? ""),
    studentLabel(className, r.number),
    String(r.talesRead),
    String(r.points),
    String(r.words),
    r.pre ? String(r.pre.score) : "",
    r.post ? String(r.post.score) : "",
    String((r.pre ?? r.post)?.total ?? ""),
  ])];
  return BOM + lines.map((cells) => cells.map(csvCell).join(";") + "\r\n").join("");
}
