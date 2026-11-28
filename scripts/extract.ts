import mammoth from "mammoth";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { People } from "../src/content/schema";
import { SOURCES, type SourceSpec } from "../content/sources";
import { isMain } from "./lib/is-main";

export type RawTale = {
  slug: string;
  people: People;
  title: string;
  paragraphs: string[];
  collectorNote?: string;
};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const norm = (s: string) =>
  s.replace(/^\s*\d+\.\s*/, "").replace(/\s+/g, " ").trim();

const decodeEntities = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");

/** Footnote reference marks: a <sup> that holds only a 1-2 digit number. */
export const dropFootnoteSup = (html: string) => html.replace(/<sup>\s*\d{1,2}\s*<\/sup>/gi, "");

/**
 * Footnote marks typed as plain text (the Tatar file has «Ак кан 1 белән», «шайманнарын1 тагып»):
 * a 1-2 digit number glued to the end of a word, or standing alone right after a word and before
 * a space or punctuation. Numbers that start a sentence, years and «2.» headings are left alone.
 */
export const stripFootnoteDigits = (text: string) =>
  text
    .replace(/(?<=\p{L})\d{1,2}(?=[\s,.;:!?»"”)]|$)/gu, "")
    .replace(/(?<=\p{L}) \d{1,2}(?=[ ,;:])/gu, "");

export const MAX_PARAGRAPH = 1500;
const TARGET_CHUNK = 900;

/** Split an over-long paragraph at sentence boundaries into ~600-900 char chunks. */
export function splitParagraph(text: string): string[] {
  if (text.length <= MAX_PARAGRAPH) return [text];
  const flat = text.replace(/\s+/g, " ").trim();
  const sentences = flat.split(/(?<=[.!?…]["»”“']?)\s+/u);
  const chunks: string[] = [];
  let cur = "";
  for (const sent of sentences) {
    if (cur && cur.length + 1 + sent.length > TARGET_CHUNK) {
      chunks.push(cur);
      cur = sent;
    } else {
      cur = cur ? `${cur} ${sent}` : sent;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

const isCollectorNote = (p: string) =>
  /^\(.*\)$/s.test(p) && p.includes("язып алынды");

export async function extractFile(file: string, spec: SourceSpec): Promise<RawTale[]> {
  const abs = path.isAbsolute(file) ? file : path.join(ROOT, file);
  // mammoth.extractRawText silently drops <w:br/> soft line breaks (the Kyrgyz file
  // glues lines together with them), so go through HTML: <p> = paragraph, <br> = line.
  const { value: html } = await mammoth.convertToHtml({ path: abs });
  const paras = dropFootnoteSup(html)
    .replace(/<br\s*\/?>/gi, "\n")
    .split(/<\/p>/i)
    .map((chunk) => stripFootnoteDigits(decodeEntities(chunk.replace(/<[^>]*>/g, ""))))
    .flatMap((p) => p.split("\n"))
    .map((p) => p.trim())
    .filter((p) => p !== "");

  const byMatch = new Map(spec.tales.map((t) => [norm(t.match), t]));
  const out = new Map<string, RawTale>();
  let current: RawTale | null = null;
  for (const p of paras) {
    const spec1 = byMatch.get(norm(p));
    if (spec1 && !out.has(spec1.slug)) {
      current = { slug: spec1.slug, people: spec.people, title: spec1.title, paragraphs: [] };
      out.set(spec1.slug, current);
      continue;
    }
    if (!current) continue; // file-level heading before the first tale
    if (spec.people === "tt" && isCollectorNote(p)) {
      current.collectorNote = current.collectorNote ? `${current.collectorNote} ${p}` : p;
      continue;
    }
    current.paragraphs.push(...splitParagraph(p));
  }
  return spec.tales.map((t) => out.get(t.slug)).filter((t): t is RawTale => !!t);
}

async function main() {
  const dir = path.join(ROOT, "content", "raw");
  await mkdir(dir, { recursive: true });
  for (const spec of SOURCES) {
    for (const tale of await extractFile(spec.file, spec)) {
      await writeFile(path.join(dir, `${tale.slug}.json`), JSON.stringify(tale, null, 2) + "\n", "utf8");
      console.log(`${tale.slug}: ${tale.paragraphs.length} paragraphs${tale.collectorNote ? " (+note)" : ""}`);
    }
  }
}

if (isMain(import.meta.url)) {
  main();
}
