import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { GlossarySchema, TaleSchema, type Glossary, type Paragraph, type Tale, type Token } from "../src/content/schema";
import { tokenize } from "../src/content/tokenize";
import { dropOverlappingUnits } from "../src/content/units";
import { DraftTaleSchema } from "./prepare/prepare-tale";
import { isMain } from "./lib/is-main";
import { readGlossaryReview, readTaleReview, type ReviewedTale } from "./review/read";

/* ---------- buildTale: reviewed (Excel) -> site format. Only verified rows get through. ---------- */

function paragraphOf(text: string, tokens: Token[], kk?: string): Paragraph {
  // read.ts already re-tokenizes rejected fixes; only repair a text/tokens mismatch here.
  const fine = tokens.map((t) => t.t).join("") === text;
  return { tokens: fine ? tokens : tokenize(text), ...(kk ? { kk } : {}) };
}

/**
 * Tokenizes the short version and links its words through the tale's own full text: a word gets the
 * lemmaId its lowercased surface form has in the full text. Words that never occur in the full text,
 * or whose surface form has two different lemmas there, stay unlinked (no paid call, no guessing).
 */
export function linkShort(full: Paragraph[], texts: string[]): Paragraph[] {
  const bySurface = new Map<string, string | null>();
  for (const p of full)
    for (const t of p.tokens) {
      if (!t.w || !t.lemmaId) continue;
      const k = t.t.toLowerCase();
      const seen = bySurface.get(k);
      bySurface.set(k, seen === undefined || seen === t.lemmaId ? t.lemmaId : null);
    }
  return texts.map((text) => ({
    tokens: tokenize(text).map((t) => {
      const id = t.w ? bySurface.get(t.t.toLowerCase()) : undefined;
      return id ? { ...t, lemmaId: id } : t;
    }),
  }));
}

export function buildTale(r: ReviewedTale): Tale {
  const paragraphs = r.paragraphs.map((p) => paragraphOf(p.text, p.tokens, p.kkVerified && p.kk ? p.kk : undefined));
  const short = r.shortVerified && r.short?.length ? linkShort(paragraphs, r.short) : undefined;
  return {
    slug: r.slug,
    people: r.people,
    title: r.title,
    ...(r.titleKkVerified && r.titleKk ? { titleKk: r.titleKk } : {}),
    readingMinutes: r.readingMinutes,
    ...(r.warning ? { warning: r.warning } : {}),
    ...(r.twinOf ? { twinOf: r.twinOf } : {}),
    ...(r.cover?.src ? { cover: r.cover } : {}),
    ...(r.collectorNote ? { collectorNote: r.collectorNote } : {}),
    paragraphs,
    ...(short ? { short } : {}),
    units: dropOverlappingUnits(r.units).kept,
    hidden: r.hidden.filter((h) => h.verified).map(({ verified: _v, ...h }) => h),
    secrets: r.secrets.filter((s) => s.verified).map(({ verified: _v, ...s }) => s),
    quiz: r.quiz.filter((q) => q.verified).map(({ verified: _v, ...q }) => q),
    // Incomplete verified cards are kept so that validateContent reports them.
    know: r.know.filter((k) => k.verified).map(({ image, credit, textKk }) => ({ image, credit, textKk })),
  };
}

/* ---------- resolveLinks: a partial import (some tales not reviewed yet) ---------- */

/** Drops a twinOf or a secret that leads to a tale outside this import, with a warning for each. */
export function resolveLinks(tales: Tale[]): { tales: Tale[]; warnings: string[] } {
  const slugs = new Set(tales.map((t) => t.slug));
  const warnings: string[] = [];
  const out = tales.map((t) => {
    let next = t;
    if (t.twinOf && !slugs.has(t.twinOf)) {
      warnings.push(`${t.slug}: twinOf «${t.twinOf}» әлі импортталмаған, сілтеме алынып тасталды (twin not imported yet, link dropped)`);
      const { twinOf: _tw, ...rest } = next;
      void _tw;
      next = rest;
    }
    const secrets = t.secrets.filter((s) => {
      if (slugs.has(s.toSlug)) return true;
      warnings.push(`${t.slug}: secret ${s.id} → «${s.toSlug}» әлі импортталмаған, алынып тасталды (target not imported yet, secret dropped)`);
      return false;
    });
    return secrets.length === t.secrets.length ? next : { ...next, secrets };
  });
  return { tales: out, warnings };
}

/* ---------- validateContent ---------- */

export function validateContent(tales: Tale[], glossary: Glossary): string[] {
  const errors: string[] = [];
  const bySlug = new Map<string, Tale>();
  for (const t of tales) {
    if (bySlug.has(t.slug)) errors.push(`${t.slug}: slug қайталанды (duplicate slug)`);
    bySlug.set(t.slug, t);
  }
  const wordAt = (t: Tale, para: number, i: number) => t.paragraphs[para]?.tokens[i]?.w === true;

  for (const e of Object.values(glossary)) {
    if (!e.verified) continue;
    if (!e.kk.trim()) errors.push(`глоссарий ${e.id}: тексерілген, бірақ «Қазақша» бос (verified entry without kk)`);
    if (!e.meaningKk.trim())
      errors.push(`глоссарий ${e.id}: тексерілген, бірақ «Мағынасы» бос (verified entry without meaningKk)`);
  }

  for (const t of tales) {
    t.paragraphs.forEach((p, pi) => {
      for (const tok of p.tokens) {
        if (tok.lemmaId && !glossary[tok.lemmaId])
          errors.push(`${t.slug}, абзац ${pi + 1}: lemmaId «${tok.lemmaId}» глоссарийде жоқ (not in glossary)`);
      }
    });
    (t.short ?? []).forEach((p, pi) => {
      for (const tok of p.tokens) {
        if (tok.lemmaId && !glossary[tok.lemmaId])
          errors.push(`${t.slug}, қысқа нұсқа ${pi + 1}: lemmaId «${tok.lemmaId}» глоссарийде жоқ (not in glossary)`);
      }
    });
    const byPara = new Map<number, Tale["units"]>();
    for (const u of t.units) byPara.set(u.para, [...(byPara.get(u.para) ?? []), u]);
    for (const list of byPara.values()) {
      const sorted = [...list].sort((a, b) => a.from - b.from || a.to - b.to);
      for (let i = 1; i < sorted.length; i++)
        if (sorted[i].from <= sorted[i - 1].to)
          errors.push(
            `${t.slug}: units ${sorted[i - 1].id} and ${sorted[i].id} overlap in paragraph ${sorted[i].para + 1}`,
          );
    }
    for (const u of t.units) {
      if (!glossary[u.lemmaId]) errors.push(`${t.slug}: unit ${u.id}: lemmaId «${u.lemmaId}» not in glossary`);
      if (!wordAt(t, u.para, u.from) || !wordAt(t, u.para, u.to))
        errors.push(`${t.slug}: unit ${u.id}: from/to (${u.from}–${u.to}) must point at word tokens of paragraph ${u.para + 1}`);
    }
    for (const h of t.hidden) {
      if (!wordAt(t, h.para, h.after))
        errors.push(`${t.slug}: hidden ${h.id}: para ${h.para + 1} / token ${h.after} is not a word token`);
    }
    for (const s of t.secrets) {
      if (!wordAt(t, s.para, s.after))
        errors.push(`${t.slug}: secret ${s.id}: para ${s.para + 1} / token ${s.after} is not a word token`);
      if (!bySlug.has(s.toSlug)) errors.push(`${t.slug}: secret ${s.id} leads to missing tale «${s.toSlug}»`);
    }
    if (t.twinOf) {
      const twin = bySlug.get(t.twinOf);
      if (!twin) errors.push(`${t.slug}: twinOf «${t.twinOf}» not found`);
      else if (twin.twinOf !== t.slug) errors.push(`${t.slug}: twinOf «${t.twinOf}» is not symmetric (${t.twinOf} does not point back)`);
    }
    for (const q of t.quiz) {
      if (!(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length))
        errors.push(`${t.slug}: quiz ${q.id}: answer index ${q.answer} is outside the options`);
    }
    t.know.forEach((k, i) => {
      if (!k.image) errors.push(`${t.slug}: know card ${i + 1}: know card without image`);
      if (!k.credit || !k.textKk) errors.push(`${t.slug}: know card ${i + 1}: credit and text are required`);
    });
  }
  return errors;
}

/* ---------- Covers dropped into public/covers/ ---------- */

const COVER_EXT = [".jpg", ".jpeg", ".png", ".webp"];

/**
 * A tale whose workbook names no cover gets public/covers/<slug>.jpg|.jpeg|.png|.webp when that file
 * exists, so the team only has to drop the picture into the folder. A cover named in Excel wins.
 */
export function withCoverFile(t: Tale, publicDir: string): Tale {
  if (t.cover?.src) return t;
  for (const ext of COVER_EXT) {
    if (existsSync(path.join(publicDir, "covers", t.slug + ext))) return { ...t, cover: { src: `/covers/${t.slug}${ext}`, credit: "" } };
  }
  return t;
}

const fileIn = (dir: string, name: string) => COVER_EXT.map((e) => name + e).find((n) => existsSync(path.join(dir, n)));

/**
 * A «Біліп ал» card with no picture in Excel gets public/know/<slug>-<n>.jpg|… (n = its row, from 1)
 * when that file exists. Those pictures are drawn by AI, so the credit says so. With --accept-all
 * such a card counts as approved (read.ts holds back every card that has no picture).
 */
export function withKnowFiles(r: ReviewedTale, publicDir: string, acceptAll = false): ReviewedTale {
  const dir = path.join(publicDir, "know");
  return {
    ...r,
    know: r.know.map((k, i) => {
      if (k.image) return k;
      const file = fileIn(dir, `${r.slug}-${i + 1}`);
      return file ? { ...k, image: `/know/${file}`, credit: k.credit || "ЖИ салған сурет", verified: k.verified || acceptAll } : k;
    }),
  };
}

/* ---------- CLI ---------- */

type Io = { log: (s: string) => void; error: (s: string) => void };

/** A file the import needs: when it is missing, a message for the team (Kazakh + English), not a stack trace. */
function needFile(file: string, root: string, kk: string, en: string): string {
  if (existsSync(file)) return file;
  const rel = path.relative(root, file);
  throw new Error(`${rel} табылмады: ${kk}.\n(${rel} not found: ${en}.)`);
}

export async function main(root = process.cwd(), io: Io = console, opts: { acceptAll?: boolean } = {}): Promise<number> {
  const reviewDir = path.join(root, "content", "review", "tales");
  if (!existsSync(reviewDir)) {
    io.log("content/review/tales/ not found: nothing to import yet. Run `npm run content:prepare` and `npm run review:export` first.");
    return 0;
  }
  try {
    const gFile = needFile(
      path.join(root, "content", "review", "glossary.xlsx"),
      root,
      "алдымен `npm run review:export` іске қосыңыз",
      "run `npm run review:export` first",
    );
    const files = (await readdir(reviewDir)).filter((f) => f.endsWith(".xlsx") && !f.startsWith("~$")).sort();
    const built: Tale[] = [];
    for (const f of files) {
      const slug = f.replace(/\.xlsx$/, "");
      const draftFile = needFile(
        path.join(root, "content", "draft", `${slug}.json`),
        root,
        `${f} бар, бірақ оның ЖИ дайындамасы жоқ; \`npm run content:prepare -- --only ${slug}\` іске қосыңыз немесе ${f} файлын алып тастаңыз`,
        `${f} has no draft; run \`npm run content:prepare -- --only ${slug}\` or remove ${f}`,
      );
      const draft = DraftTaleSchema.parse(JSON.parse(await readFile(draftFile, "utf8")));
      built.push(TaleSchema.parse(withCoverFile(buildTale(withKnowFiles(await readTaleReview(path.join(reviewDir, f), draft, opts), path.join(root, "public"), opts.acceptAll)), path.join(root, "public"))));
    }
    const glossary = GlossarySchema.parse(await readGlossaryReview(gFile, opts));
    if (opts.acceptAll)
      io.log("--accept-all: бос «Тексерілді» ұяшықтары «иә» деп есептелді (ЖИ мазмұны тексерусіз жарияланады).");
    const { tales, warnings } = resolveLinks(built);
    for (const w of warnings) io.log(`ескерту (warning): ${w}`);
    const errors = validateContent(tales, glossary);
    if (errors.length) {
      io.error(`Content is invalid (${errors.length}):`);
      for (const e of errors) io.error(" - " + e);
      return 1;
    }
    const out = path.join(root, "content", "tales");
    await mkdir(out, { recursive: true });
    for (const t of tales) await writeFile(path.join(out, `${t.slug}.json`), JSON.stringify(t, null, 2) + "\n");
    await writeFile(path.join(root, "content", "glossary.json"), JSON.stringify(glossary, null, 2) + "\n");
    io.log(`Imported ${tales.length} tales and ${Object.keys(glossary).length} glossary entries.`);
    return 0;
  } catch (e) {
    // Row-numbered review errors and missing files are for the team: the message is enough.
    io.error(e instanceof Error ? e.message : String(e));
    return 1;
  }
}

if (isMain(import.meta.url)) {
  main(process.cwd(), console, { acceptAll: process.argv.includes("--accept-all") }).then((c) => process.exit(c), (e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
}
