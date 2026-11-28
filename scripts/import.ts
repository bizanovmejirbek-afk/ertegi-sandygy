import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { GlossarySchema, TaleSchema, type Glossary, type Paragraph, type Tale, type Token } from "../src/content/schema";
import { tokenize } from "../src/content/tokenize";
import { DraftTaleSchema } from "./prepare/prepare-tale";
import { readGlossaryReview, readTaleReview, type ReviewedTale } from "./review/read";

/* ---------- buildTale: reviewed (Excel) -> site format. Only verified rows get through. ---------- */

function paragraphOf(text: string, tokens: Token[], kk?: string): Paragraph {
  // read.ts already re-tokenizes rejected fixes; only repair a text/tokens mismatch here.
  const fine = tokens.map((t) => t.t).join("") === text;
  return { tokens: fine ? tokens : tokenize(text), ...(kk ? { kk } : {}) };
}

export function buildTale(r: ReviewedTale): Tale {
  const paragraphs = r.paragraphs.map((p) => paragraphOf(p.text, p.tokens, p.kkVerified && p.kk ? p.kk : undefined));
  const short = r.shortVerified && r.short?.length ? r.short.map((s) => ({ tokens: tokenize(s) })) : undefined;
  return {
    slug: r.slug,
    people: r.people,
    title: r.title,
    titleKk: r.titleKk,
    readingMinutes: r.readingMinutes,
    ...(r.warning ? { warning: r.warning } : {}),
    ...(r.twinOf ? { twinOf: r.twinOf } : {}),
    ...(r.cover?.src ? { cover: r.cover } : {}),
    ...(r.collectorNote ? { collectorNote: r.collectorNote } : {}),
    paragraphs,
    ...(short ? { short } : {}),
    units: r.units,
    hidden: r.hidden.filter((h) => h.verified).map(({ verified: _v, ...h }) => h),
    secrets: r.secrets.filter((s) => s.verified).map(({ verified: _v, ...s }) => s),
    quiz: r.quiz.filter((q) => q.verified).map(({ verified: _v, ...q }) => q),
    // Incomplete verified cards are kept so that validateContent reports them.
    know: r.know.filter((k) => k.verified).map(({ image, credit, textKk }) => ({ image, credit, textKk })),
  };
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

  for (const t of tales) {
    t.paragraphs.forEach((p, pi) => {
      for (const tok of p.tokens) {
        if (tok.lemmaId && !glossary[tok.lemmaId])
          errors.push(`${t.slug}, абзац ${pi + 1}: lemmaId «${tok.lemmaId}» глоссарийде жоқ (not in glossary)`);
      }
    });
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

/* ---------- CLI ---------- */

async function main(): Promise<number> {
  const root = process.cwd();
  const reviewDir = path.join(root, "content", "review", "tales");
  if (!existsSync(reviewDir)) {
    console.log("content/review/tales/ not found: nothing to import yet. Run `npm run content:prepare` and `npm run review:export` first.");
    return 0;
  }
  const files = (await readdir(reviewDir)).filter((f) => f.endsWith(".xlsx") && !f.startsWith("~$")).sort();
  const tales: Tale[] = [];
  for (const f of files) {
    const slug = f.replace(/\.xlsx$/, "");
    const draft = DraftTaleSchema.parse(JSON.parse(await readFile(path.join(root, "content", "draft", `${slug}.json`), "utf8")));
    tales.push(TaleSchema.parse(buildTale(await readTaleReview(path.join(reviewDir, f), draft))));
  }
  const glossary = GlossarySchema.parse(await readGlossaryReview(path.join(root, "content", "review", "glossary.xlsx")));
  const errors = validateContent(tales, glossary);
  if (errors.length) {
    console.error(`Content is invalid (${errors.length}):`);
    for (const e of errors) console.error(" - " + e);
    return 1;
  }
  const out = path.join(root, "content", "tales");
  await mkdir(out, { recursive: true });
  for (const t of tales) await writeFile(path.join(out, `${t.slug}.json`), JSON.stringify(t, null, 2) + "\n");
  await writeFile(path.join(root, "content", "glossary.json"), JSON.stringify(glossary, null, 2) + "\n");
  console.log(`Imported ${tales.length} tales and ${Object.keys(glossary).length} glossary entries.`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().then((c) => process.exit(c), (e) => { console.error(e); process.exit(1); });
}
