// Teacher's local roster: names and secret words never leave this browser.
// Client-side module: must not import anything server-only.
import { get, set } from "idb-keyval";
import { z } from "zod";
import { translitClassName } from "./codes";

export type Roster = {
  classId: string;
  className: string;
  code: string;
  names: Record<number, string>;
  secrets: Record<number, string>;
  savedAt: string;
  exportedAt?: string;
};

const WRONG_CLASS = "Бұл файл басқа сыныпқа арналған.";
const BAD_FILE = "Файл қате: бұл сынып тізімі емес.";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const SAVE_GRACE_MS = 5000;

const keyOf = (classId: string) => `roster:${classId}`;

export async function loadRoster(classId: string): Promise<Roster | null> {
  return (await get<Roster>(keyOf(classId))) ?? null;
}

export async function saveRoster(r: Roster): Promise<void> {
  await set(keyOf(r.classId), { ...r, savedAt: new Date().toISOString() });
}

// JSON turns numeric keys into strings; accept whole numbers 1-40 and normalise.
const numberMap = z.record(z.string(), z.string()).transform((rec, ctx) => {
  const out: Record<number, string> = {};
  for (const [k, v] of Object.entries(rec)) {
    const n = Number(k);
    if (!/^\d+$/.test(k) || !Number.isInteger(n) || n < 1 || n > 40) {
      ctx.addIssue({ code: "custom", message: `bad key ${k}` });
      return z.NEVER;
    }
    out[n] = v;
  }
  return out;
});

const rosterSchema = z.object({
  classId: z.string().min(1),
  className: z.string().min(1),
  code: z.string().min(1),
  names: numberMap,
  secrets: numberMap,
  savedAt: z.string(),
  exportedAt: z.string().optional(),
});

export function rosterToFile(r: Roster): { filename: string; json: string; roster: Roster } {
  const roster: Roster = { ...r, exportedAt: new Date().toISOString() };
  return {
    filename: `synyp-${translitClassName(r.className)}.json`,
    json: JSON.stringify(roster, null, 2),
    roster,
  };
}

export function rosterFromFile(json: string, expectedClassId?: string): Roster {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error(BAD_FILE);
  }
  const parsed = rosterSchema.safeParse(raw);
  if (!parsed.success) throw new Error(BAD_FILE);
  if (expectedClassId !== undefined && parsed.data.classId !== expectedClassId) {
    throw new Error(WRONG_CLASS);
  }
  return parsed.data;
}

export function needsBackup(r: Roster, now: Date): boolean {
  if (!r.exportedAt) return true;
  const exported = Date.parse(r.exportedAt);
  // Saving the exported roster stamps savedAt a moment after exportedAt: that is not a change.
  return Date.parse(r.savedAt) > exported + SAVE_GRACE_MS && now.getTime() - exported > WEEK_MS;
}
