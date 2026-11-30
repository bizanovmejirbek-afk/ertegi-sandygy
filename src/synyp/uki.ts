import "server-only";
import type { Tale } from "@/content/schema";
import type { Store } from "./store";
import { buildRetelling, cleanRetelling } from "./uki-prompt";

export type UkiLlm = (p: { system: string; user: string }) => Promise<{
  text: string;
  inputTokens: number;
  outputTokens: number;
}>;

/** Claude answered (and charged) but the answer can't be used: refusal, cut at max_tokens, or empty. */
export class UkiBilledError extends Error {
  constructor(public stop: string, public inputTokens: number, public outputTokens: number) {
    super(`uki: unusable answer (${stop})`);
    this.name = "UkiBilledError";
  }
}

/**
 * A safe one-line reason for the server log: the error's name plus a label, status or cause code.
 * Never the message itself (an SDK message can quote a header, i.e. the key).
 */
export function failureHint(e: unknown): string {
  if (e instanceof UkiBilledError) return e.stop;
  const err = e as { name?: unknown; message?: unknown; status?: unknown; cause?: { code?: unknown } } | null;
  const name = typeof err?.name === "string" ? err.name : "error";
  const msg = typeof err?.message === "string" ? err.message : "";
  if (typeof err?.status === "number") return `${name} ${err.status}`;
  if (/ByteString|header/i.test(msg)) return `${name} bad-key-chars`;
  const code = typeof err?.cause?.code === "string" ? err.cause.code : "";
  if (code || /fetch failed|network|ECONN|ENOTFOUND|timed? ?out/i.test(msg)) return `${name} network${code ? ` ${code}` : ""}`;
  return `${name} code`;
}

export const UKI_MESSAGES = {
  limit: "Ақылды үкі демалып жатыр, ертең кел.",
  failed: "Ақылды үкі қазір жауап бере алмады. Кейінірек қайталап көр.",
  bad: "Ертегіні 2–3 сөйлеммен жаз (400 таңбаға дейін).",
  "not-read": "Алдымен ертегіні соңына дейін оқы.",
} as const;

export type UkiReason = keyof typeof UKI_MESSAGES;
export type UkiResult = { ok: true; text: string; left: number } | { ok: false; reason: UkiReason };

/** Claude Haiku 5.5 prices, USD per token. */
export const PRICE = { input: 0.1 / 1_000_000, output: 0.5 / 1_000_000 } as const;
export const costUsd = (input: number, output: number) => input * PRICE.input + output * PRICE.output;

/** The school day in Kazakhstan (one time zone, UTC+5): "YYYY-MM-DD". */
export function almatyDay(now: Date): string {
  return new Date(now.getTime() + 5 * 3_600_000).toISOString().slice(0, 10);
}

export type UkiDeps = { llm: UkiLlm; tale: (slug: string) => Promise<Tale | null>; now: Date };

/**
 * One retelling: checks the text, that the tale was finished and every limit, reserves a usage row
 * (its rank decides the child's and class's limits, so parallel asks can't all pass), asks Claude and
 * records the tokens. A failed call deletes its reservation, so the child keeps the try.
 */
export async function askUki(
  store: Store,
  deps: UkiDeps,
  student: { studentId: string; classId: string },
  req: { slug: string; text: string },
): Promise<UkiResult> {
  const text = cleanRetelling(req.text);
  const tale = text ? await deps.tale(req.slug) : null;
  if (!text || !tale) return { ok: false, reason: "bad" };

  const progress = await store.progressOf(student.studentId);
  if (!progress.some((p) => p.taleSlug === req.slug && p.readDone)) return { ok: false, reason: "not-read" };

  const cls = await store.classById(student.classId);
  if (!cls) return { ok: false, reason: "bad" };
  const day = almatyDay(deps.now);
  const settings = await store.aiSettings();
  const [mine, ours, site, month] = await Promise.all([
    store.aiCallsCount({ studentId: student.studentId, day }),
    store.aiCallsCount({ classId: student.classId, day }),
    store.aiCallsCount({ day }),
    store.aiMonthTotals(day.slice(0, 8) + "01"),
  ]);
  if (
    mine >= cls.aiStudentLimit ||
    ours >= cls.aiClassLimit ||
    site >= settings.siteDailyLimit ||
    costUsd(month.input, month.output) >= settings.monthlyBudgetUsd
  ) {
    return { ok: false, reason: "limit" };
  }

  const id = await store.reserveAiCall(student.studentId, student.classId, day);
  const [myRank, classRank, siteRank] = await Promise.all([
    store.aiCallsCount({ studentId: student.studentId, day, upToId: id }),
    store.aiCallsCount({ classId: student.classId, day, upToId: id }),
    store.aiCallsCount({ day, upToId: id }),
  ]);
  if (myRank > cls.aiStudentLimit || classRank > cls.aiClassLimit || siteRank > settings.siteDailyLimit) {
    await store.finishAiCall(id, false, 0, 0);
    return { ok: false, reason: "limit" };
  }

  let answer: Awaited<ReturnType<UkiLlm>>;
  try {
    answer = await deps.llm(buildRetelling(tale, text));
  } catch (e) {
    // A billed failure keeps its row with the real tokens: it counts toward every limit and the budget.
    // Only a call that never got an answer (network, 5xx) is deleted, so the child keeps that try.
    if (e instanceof UkiBilledError) await store.finishAiCall(id, false, e.inputTokens, e.outputTokens);
    else await store.finishAiCall(id, false, 0, 0);
    console.error("uki: call failed", failureHint(e));
    return { ok: false, reason: "failed" };
  }
  await store.finishAiCall(id, true, answer.inputTokens, answer.outputTokens);
  const used = await store.aiCallsCount({ studentId: student.studentId, day });
  return { ok: true, text: answer.text, left: Math.max(0, cls.aiStudentLimit - used) };
}
