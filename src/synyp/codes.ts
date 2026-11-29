// Class codes, student labels and secret words.
// Pure code: safe to import on the client (studentLabel, translitClassName, normalizeCode).
// Secret hashing lives in the server-only ./hash.ts, so no crypto polyfill reaches the browser.

export const SECRET_WORDS: readonly string[] = [
  "аю", "барыс", "бота", "бура", "жылан", "жолбарыс", "марал", "нар", "сазан", "сусар",
  "тай", "тиын", "арыстан", "тоты", "маймыл", "пил", "кит", "зебра", "лама", "панда",
];

const CODE_WORDS = ["ALMA", "ANAR", "BOTA", "TULKI", "BURKIT", "ARAI", "AIDAI", "SAMAL"];

const pick = <T,>(list: readonly T[], rand: () => number): T =>
  list[Math.min(list.length - 1, Math.floor(rand() * list.length))];

export function makeSecret(rand: () => number = Math.random): string {
  const word = pick(SECRET_WORDS, rand);
  const n = 100 + Math.min(899, Math.floor(rand() * 900));
  return `${word}-${n}`;
}

export function normalizeSecret(s: string): string {
  return s.trim().toLowerCase().replace(/[\s_–—]+/g, "-");
}

const TRANSLIT: Record<string, string> = {
  А: "A", Б: "B", В: "V", Г: "G", Ғ: "G", Д: "D", Е: "E", Ё: "E", Ж: "ZH", З: "Z",
  И: "I", Й: "I", К: "K", Қ: "Q", Л: "L", М: "M", Н: "N", Ң: "N", О: "O", Ө: "O",
  П: "P", Р: "R", С: "S", Т: "T", У: "U", Ұ: "U", Ү: "U", Ф: "F", Х: "H", Һ: "H",
  Ц: "TS", Ч: "CH", Ш: "SH", Щ: "SH", Ы: "Y", І: "I", Э: "E", Ю: "YU", Я: "YA", Ә: "A",
};

export function translitClassName(name: string): string {
  let out = "";
  for (const ch of name.toUpperCase()) {
    if (/[0-9A-Z]/.test(ch)) out += ch;
    else if (TRANSLIT[ch] !== undefined) out += TRANSLIT[ch];
  }
  return out;
}

/**
 * Candidate class code for try number `attempt` (0, 1, 2, …): a random word plus the class name,
 * e.g. ALMA-5B; from the first collision on, also a random 10–99 suffix, e.g. BOTA-5B-47.
 * 8 words × 90 numbers leave plenty of room for many classes with the same name.
 */
export function makeClassCode(name: string, attempt: number, rand: () => number = Math.random): string {
  const base = `${pick(CODE_WORDS, rand)}-${translitClassName(name)}`;
  if (attempt === 0) return base;
  return `${base}-${10 + Math.min(89, Math.floor(rand() * 90))}`;
}

const LOOKALIKE: Record<string, string> = {
  А: "A", В: "B", Е: "E", К: "K", М: "M", Н: "H", О: "O", Р: "P", С: "C", Т: "T", Х: "X",
  а: "A", в: "B", е: "E", к: "K", м: "M", н: "H", о: "O", р: "P", с: "C", т: "T", х: "X",
};

export function normalizeCode(s: string): string {
  return s
    .trim()
    .replace(/[АВЕКМНОРСТХавекмнорстх]/g, (c) => LOOKALIKE[c])
    .toUpperCase()
    .replace(/\s+/g, "-");
}

export function studentLabel(className: string, n: number): string {
  return `${className}-${String(n).padStart(2, "0")}`;
}
