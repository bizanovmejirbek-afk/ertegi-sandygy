import type { Token } from "./schema";

const WORD = /[\p{L}\p{M}]+(?:[-'ʼ’][\p{L}\p{M}]+)*/gu;

export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let last = 0;
  for (const m of text.matchAll(WORD)) {
    const i = m.index ?? 0;
    if (i > last) tokens.push({ t: text.slice(last, i), w: false });
    tokens.push({ t: m[0], w: true });
    last = i + m[0].length;
  }
  if (last < text.length) tokens.push({ t: text.slice(last), w: false });
  return tokens;
}
