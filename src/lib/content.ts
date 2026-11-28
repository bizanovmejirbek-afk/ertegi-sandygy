import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { SOURCES } from "../../content/sources";
import { PEOPLES } from "../content/peoples";
import { GlossarySchema, TaleSchema, type Glossary, type Tale } from "../content/schema";

export type TaleSummary = Pick<
  Tale,
  "slug" | "people" | "title" | "titleKk" | "readingMinutes" | "warning" | "twinOf" | "cover"
> & { hiddenCount: number };

function contentDir(): string {
  return path.resolve(process.cwd(), process.env.CONTENT_DIR ?? "content");
}

async function readTaleFile(file: string): Promise<Tale> {
  const raw = await readFile(file, "utf8");
  try {
    return TaleSchema.parse(JSON.parse(raw));
  } catch (e) {
    throw new Error(`Invalid tale file ${file}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export async function getAllTales(): Promise<TaleSummary[]> {
  const dir = path.join(contentDir(), "tales");
  let files: string[];
  try {
    files = (await readdir(dir)).filter((f) => f.endsWith(".json"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
  const tales = await Promise.all(files.map((f) => readTaleFile(path.join(dir, f))));
  const order = new Map<string, number>();
  SOURCES.forEach((s) => s.tales.forEach((t, i) => order.set(t.slug, i)));
  const rank = (s: string) => order.get(s) ?? Number.MAX_SAFE_INTEGER;
  tales.sort(
    (a, b) =>
      PEOPLES.indexOf(a.people) - PEOPLES.indexOf(b.people) ||
      rank(a.slug) - rank(b.slug) ||
      a.slug.localeCompare(b.slug),
  );
  return tales.map((t) => ({
    slug: t.slug,
    people: t.people,
    title: t.title,
    titleKk: t.titleKk,
    readingMinutes: t.readingMinutes,
    warning: t.warning,
    twinOf: t.twinOf,
    cover: t.cover,
    hiddenCount: t.hidden.length,
  }));
}

export async function getTale(slug: string): Promise<Tale | null> {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  try {
    return await readTaleFile(path.join(contentDir(), "tales", `${slug}.json`));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

export async function getGlossaryFor(tale: Tale): Promise<Glossary> {
  const file = path.join(contentDir(), "glossary.json");
  let all: Glossary;
  try {
    all = GlossarySchema.parse(JSON.parse(await readFile(file, "utf8")));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw new Error(`Invalid glossary file ${file}: ${e instanceof Error ? e.message : String(e)}`);
  }
  const ids = new Set<string>();
  for (const p of [...tale.paragraphs, ...(tale.short ?? [])])
    for (const t of p.tokens) if (t.lemmaId) ids.add(t.lemmaId);
  for (const u of tale.units) ids.add(u.lemmaId);
  const out: Glossary = {};
  for (const id of ids) if (all[id]) out[id] = all[id];
  return out;
}

export function sozdikqorUrl(kk: string): string {
  return `https://sozdikqor.kz/search?q=${encodeURIComponent(kk)}`;
}
