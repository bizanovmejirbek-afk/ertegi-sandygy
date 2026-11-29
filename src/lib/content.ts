import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { SOURCES } from "../../content/sources";
import { PEOPLES } from "../content/peoples";
import { GlossarySchema, TaleSchema, type Glossary, type GlossaryEntry, type Tale } from "../content/schema";

export type TaleSummary = Pick<
  Tale,
  "slug" | "people" | "title" | "titleKk" | "readingMinutes" | "warning" | "twinOf" | "cover"
> & { hiddenCount: number };

function contentDir(): string {
  const custom = process.env.CONTENT_DIR;
  // The default is statically scoped to content/, so the build traces only that folder (see
  // next.config.ts for what is excluded); CONTENT_DIR is for tests and local previews.
  if (custom) return path.resolve(/*turbopackIgnore: true*/ process.cwd(), custom);
  return path.join(process.cwd(), "content");
}

/**
 * A production build of the real content (no CONTENT_DIR) that finds no tale publishes an empty
 * site: say so loudly at build time. The build does not fail, so a preview can go out before content.
 */
export function warnIfNoTales(count: number): void {
  if (count > 0 || process.env.NODE_ENV !== "production" || process.env.CONTENT_DIR) return;
  console.warn(
    [
      "",
      "⚠ Ертегі сандығы: content/tales/ ішінде бірде-бір ертегі жоқ — сайт бос шығады. Жарияламас бұрын `npm run import` іске қосыңыз.",
      "  (No tales in content/tales/: this build publishes an empty catalog. Run `npm run import` before deploying.)",
      "",
    ].join("\n"),
  );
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
    ...(t.titleKk ? { titleKk: t.titleKk } : {}),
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

/** The whole glossary (server only: unverified entries keep their AI text here). {} when there is no file. */
export async function getGlossary(): Promise<Glossary> {
  const file = path.join(contentDir(), "glossary.json");
  try {
    return GlossarySchema.parse(JSON.parse(await readFile(file, "utf8")));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw new Error(`Invalid glossary file ${file}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export async function getGlossaryFor(tale: Tale): Promise<Glossary> {
  const all = await getGlossary();
  const ids = new Set<string>();
  for (const p of [...tale.paragraphs, ...(tale.short ?? [])])
    for (const t of p.tokens) if (t.lemmaId) ids.add(t.lemmaId);
  for (const u of tale.units) ids.add(u.lemmaId);
  const out: Glossary = {};
  for (const id of ids) if (Object.hasOwn(all, id)) out[id] = forPage(all[id]);
  return out;
}

/** An unverified entry reaches the page with its Kazakh equivalent only: no AI text in the HTML. */
function forPage(e: GlossaryEntry): GlossaryEntry {
  if (e.verified) return e;
  const { id, lemma, people, kind, kk, verified, key, cognate } = e;
  return { id, lemma, people, kind, kk, uz: "", tt: "", kg: "", meaningKk: "", cognate, key, verified };
}

export { sozdikqorUrl } from "./sozdikqor";
