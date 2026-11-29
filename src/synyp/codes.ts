// Class codes, student labels, secret words and secret hashing.
// Pure code: safe to import on the client for studentLabel / translitClassName.
// node:crypto is loaded lazily, only inside the hashing functions (server use).

export const SECRET_WORDS: readonly string[] = [
  "аю", "барыс", "бота", "бура", "жылан", "жолбарыс", "марал", "нар", "сазан", "сусар",
  "тай", "тиын", "арыстан", "тоты", "маймыл", "пил", "кит", "зебра", "лама", "панда",
];

const CODE_WORDS = ["ALMA", "ANAR", "BOTA", "TULKI", "BURKIT", "ARAI", "AIDAI", "SAMAL"];

const pick = <T,>(list: readonly T[], rand: () => number): T =>
  list[Math.min(list.length - 1, Math.floor(rand() * list.length))];

export function makeSecret(rand: () => number = Math.random): string {
  const word = pick(SECRET_WORDS, rand);
  const n = 10 + Math.min(89, Math.floor(rand() * 90));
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

export function makeClassCode(
  name: string,
  taken: (c: string) => boolean,
  rand: () => number = Math.random,
): string {
  const base = `${pick(CODE_WORDS, rand)}-${translitClassName(name)}`;
  if (!taken(base)) return base;
  for (let i = 2; ; i++) {
    const c = `${base}${i}`;
    if (!taken(c)) return c;
  }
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

const KEYLEN = 32;

// Runs on the libuv thread pool, so it does not block the event loop.
async function scryptAsync(password: string, salt: Buffer, keylen: number): Promise<Buffer> {
  const { scrypt } = await import("node:crypto");
  return new Promise((resolve, reject) =>
    scrypt(password, salt, keylen, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashSecret(secret: string): Promise<string> {
  const { randomBytes } = await import("node:crypto");
  const salt = randomBytes(16);
  const hash = await scryptAsync(normalizeSecret(secret), salt, KEYLEN);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verifySecret(secret: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  if (!/^[0-9a-f]+$/.test(parts[1]) || !/^[0-9a-f]+$/.test(parts[2])) return false;
  const { timingSafeEqual } = await import("node:crypto");
  const expected = Buffer.from(parts[2], "hex");
  if (expected.length === 0) return false;
  const actual = await scryptAsync(normalizeSecret(secret), Buffer.from(parts[1], "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}
