import mammoth from "mammoth";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { People } from "../src/content/schema";
import { SOURCES, type SourceSpec } from "../content/sources";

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

const isCollectorNote = (p: string) =>
  /^\(.*\)$/s.test(p) && p.includes("язып алынды");

export async function extractFile(file: string, spec: SourceSpec): Promise<RawTale[]> {
  const abs = path.isAbsolute(file) ? file : path.join(ROOT, file);
  // mammoth.extractRawText silently drops <w:br/> soft line breaks (the Kyrgyz file
  // glues lines together with them), so go through HTML: <p> = paragraph, <br> = line.
  const { value: html } = await mammoth.convertToHtml({ path: abs });
  const paras = html
    .replace(/<br\s*\/?>/gi, "\n")
    .split(/<\/p>/i)
    .map((chunk) => decodeEntities(chunk.replace(/<[^>]*>/g, "")))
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
    current.paragraphs.push(p);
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
