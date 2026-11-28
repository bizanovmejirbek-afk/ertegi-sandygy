# Phase 1 — Content Pipeline, Catalog and Reader Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build phase 1 of «Ертегі сандығы»: turn the four .docx tale files into AI-prepared, team-reviewed JSON content (docx → Claude → Excel → JSON), and ship a Kazakh-language site with a tale catalog, a reading page with click-a-word popups, and per-paragraph Kazakh translations.

**Architecture:** One repository. Node/TypeScript scripts under `scripts/` build content into `content/` (drafts → Excel review workbooks → validated JSON). A Next.js App Router site in `src/` reads the validated JSON at build time (static generation). No database, no login and no live AI in this phase. Those are phases 2–4 and get their own plans.

**Tech Stack:** Node 26, TypeScript 5, Next.js 16.4 (App Router), Tailwind CSS 4.3, zod 4, `@anthropic-ai/sdk` 1.14 (`messages.parse` + `zodOutputFormat`), mammoth 1.13 (docx), exceljs 4.4 (xlsx), tsx 4, vitest 5 + @testing-library/react 16 + jsdom, @playwright/test 1.65.

**Spec:** `docs/superpowers/specs/2026-11-28-ertegi-sandygy-design.md` (Kazakh). Supporting: `docs/research/2026-11-28-ertegi-muqabalary.md` (per-tale meaning, people symbols), mock `.superpowers/brainstorm/1526-1795878860/content/stil-v3-ertegi-kitaby.html` (visual reference).

## Global Constraints

- All user-facing UI text is Kazakh (Cyrillic). Copy strings in this plan are exact.
- Never use flags. Peoples are named «халық», always shown in the order Қазақ, Өзбек, Татар, Қырғыз, in the same size and weight.
- People codes and colours: `kz` Қазақ #2A7F86 · `uz` Өзбек #2F4D8C · `tt` Татар #4E7A3A · `kg` Қырғыз #B23A2B. Paper #F6EFE3, paper-2 #EFE4D2, ink #2B2118, muted #6E5E4E, gold #B8892F.
- Fonts: Lora (tale titles + tale text) and Nunito (UI), loaded with subsets `cyrillic`, `cyrillic-ext`, `latin`. They must render Kazakh ә ғ қ ң ө ұ ү һ і, Uzbek ў қ ғ ҳ and Tatar ә ө ү җ ң һ.
- Reading text size is at least 20px. Buttons are large, with rounded corners.
- Sozdikqor link is always built from the Kazakh equivalent: `https://sozdikqor.kz/search?q=<encodeURIComponent(kk)>`, opened with `target="_blank" rel="noopener noreferrer"`.
- Unverified AI output is never shown as fact. A glossary entry with `verified=false` shows only the Kazakh equivalent, the Sozdikqor link and the label «тексерілуде». Paragraph translations, short versions, quizzes, hidden objects, secrets and «Біліп ал» cards reach the site only when their row is verified in Excel.
- Uzbek stays in the Cyrillic script of the source files.
- No personal data in this phase. No analytics, no cookies.
- Content-prep model: `claude-opus-5-5` (skill default), `output_config: { effort: "high", format: zodOutputFormat(schema) }`, `max_tokens: 16000`, non-streaming. Credentials come from `ANTHROPIC_API_KEY` or an `ant auth login` profile. Tests never call the real API.
- Source files stay where they are, in the repo root: `Қазақ ертегілері.docx`, `Узбек Эртаклари.docx`, `татар ертегылеры .docx` (trailing space before `.docx`), `қырғыз ертегілері.docx`.
- Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Phone-width popup (360×740):** the word popup must sit fully inside the viewport as a bottom sheet. Nothing may be cut off, and the close button must be reachable. Pinned in Task 10 (e2e `popup fits on 360px screen`).
2. **Dialogue punctuation and quotes:** text like `— Чол, мен лайлакларнинг бошлиғиман, — дебди.` and `«Ұр, тоқпағым, ұр!»` must tokenize into clickable words with the dashes, commas and «» left as plain text. Pinned in Task 2.
3. **Files saved by Excel:** booleans come back as `TRUE`, `1`, `иә`, `Иә` or `ИӘ`, empty cells as `null`, and long Cyrillic text cells unchanged. Import must read all of these. Pinned in Task 5.
4. **Tale with nothing verified yet:** the page must show the original text with clickable words and *no* empty or dead buttons (no «қазақшасы», no «Қысқа нұсқа», no «Біліп ал»). Pinned in Task 10 (e2e `unverified tale shows no dead buttons`).
5. **Longest tale (Аяз би, ~27k chars, ~4,500 words):** the reader must stay responsive. The first word click shows the popup in under 500 ms. Pinned in Task 10 (e2e `long tale stays responsive`).

---

## File Structure

```
package.json, tsconfig.json, next.config.ts, vitest.config.ts, playwright.config.ts, .gitignore, .env.example
content/
  sources.ts                 # which docx, which titles, slug per tale (Task 3)
  raw/<slug>.json            # extracted text (Task 3, committed)
  draft/<slug>.json          # Claude output (Task 4, committed)
  draft/glossary.json
  review/tales/<slug>.xlsx   # team review workbooks (Task 5, committed)
  review/glossary.xlsx
  tales/<slug>.json          # validated site content (Task 6, committed)
  glossary.json
src/content/
  schema.ts                  # zod schemas + TS types for all content (Task 2)
  tokenize.ts                # text → Token[] (Task 2)
  peoples.ts                 # people codes, Kazakh names, colours, symbols (Task 2)
scripts/
  extract.ts                 # docx → content/raw (Task 3)
  prepare/llm.ts             # LlmClient interface + Anthropic implementation (Task 4)
  prepare/prompts.ts         # system prompts (Task 4)
  prepare/prepare-tale.ts    # one raw tale → draft (Task 4)
  prepare/index.ts           # CLI (Task 4)
  review/export.ts           # drafts → xlsx (Task 5)
  review/read.ts             # xlsx → drafts-with-flags (Task 5)
  import.ts                  # review → content/tales + glossary, validation (Task 6)
src/lib/content.ts           # loaders used by pages (Task 7)
src/app/layout.tsx, globals.css, page.tsx, ertegi/[slug]/page.tsx
src/components/              # PeopleSymbol, PeopleFilter, TaleCover, Hero, Header, TaleText, WordPopup, KnowCard (Tasks 8–10)
tests/unit/**, tests/e2e/**, tests/fixtures/content/**
```

---

### Task 1: Repository and project scaffold

**Files:**
- Create: `.gitignore`, `.env.example`, `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `src/app/layout.tsx`, `src/app/page.tsx`, `tests/unit/smoke.test.ts`

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `test` (vitest run), `e2e` (playwright test), `extract`, `prepare`, `review:export`, `import` (all `tsx scripts/...`). Path alias `@/*` → `src/*`. Env var `CONTENT_DIR` (default `content`) read by `src/lib/content.ts`.

- [ ] **Step 1:** `git init` in the repo root. Create `.gitignore` with `node_modules/`, `.next/`, `.env*` (but `!.env.example`), `.superpowers/`, `test-results/`, `playwright-report/`, `~$*.xlsx` (Excel lock files).
- [ ] **Step 2:** Scaffold Next.js 16 (TypeScript, App Router, Tailwind 4, `src/` dir, no ESLint prompt changes) in place, keeping the existing `.docx` and `docs/` files. Add dev deps: vitest, @vitejs/plugin-react, jsdom, @testing-library/react, @playwright/test, tsx, mammoth, exceljs, zod, @anthropic-ai/sdk. `.env.example` contains `ANTHROPIC_API_KEY=` and `CONTENT_DIR=content`.
- [ ] **Step 3:** Write `tests/unit/smoke.test.ts` asserting `1 + 1 === 2`, and configure vitest (jsdom environment for `*.test.tsx`, node for `*.test.ts`, alias `@`).
- [ ] **Step 4:** Run `npm test` → PASS. Run `npm run build` → build succeeds.
- [ ] **Step 5:** Commit: `chore: scaffold Next.js site and tooling`.

---

### Task 2: Content schema, peoples and tokenizer

**Files:**
- Create: `src/content/schema.ts`, `src/content/peoples.ts`, `src/content/tokenize.ts`
- Test: `tests/unit/schema.test.ts`, `tests/unit/tokenize.test.ts`

**Interfaces:**
- Produces (`schema.ts`, zod schema + inferred type for each):
  - `People = 'kz' | 'uz' | 'tt' | 'kg'`
  - `Token = { t: string; w: boolean; lemmaId?: string }`. `w` is true for words (clickable). Spaces and punctuation are separate tokens with `w:false`.
  - `Paragraph = { tokens: Token[]; kk?: string }`. `kk` is present only when verified.
  - `Unit = { id: string; para: number; from: number; to: number; lemmaId: string }`. These are inclusive token indexes for phrases and proverbs.
  - `Hidden = { id: string; para: number; after: number; icon: string; nameKk: string }`
  - `Secret = { id: string; para: number; after: number; toSlug: string }`
  - `QuizItem = { id: string; q: string; options: string[]; answer: number }`
  - `KnowCard = { image: string; credit: string; textKk: string }`
  - `Tale = { slug: string; people: People; title: string; titleKk: string; readingMinutes: number; warning?: string; twinOf?: string; cover?: { src: string; credit: string }; collectorNote?: string; paragraphs: Paragraph[]; short?: Paragraph[]; units: Unit[]; hidden: Hidden[]; secrets: Secret[]; quiz: QuizItem[]; know: KnowCard[] }`
  - `GlossaryEntry = { id: string; lemma: string; people: People; kind: 'word'|'phrase'|'proverb'; kk: string; uz: string; tt: string; kg: string; meaningKk: string; cognate: boolean; key: boolean; verified: boolean; grammarNote?: string; proverbKk?: string }`
  - `Glossary = Record<string, GlossaryEntry>`
- Produces (`peoples.ts`): `PEOPLES: readonly People[] = ['kz','uz','tt','kg']`. `PEOPLE_INFO: Record<People, { nameKk: string; color: string; animalKk: string; ornamentKk: string }>` with the names Қазақ/Өзбек/Татар/Қырғыз, the colours from Global Constraints, the animals Бүркіт/Хумо құсы/Ақ барс/Ақ шумқар, and the ornaments Қошқар мүйіз/Анар мен ислими/Қызғалдақ кестесі/Түндүк.
- Produces (`tokenize.ts`): `tokenize(text: string): Token[]`.

- [ ] **Step 1: Write failing tests** in `tests/unit/tokenize.test.ts`:
  - `tokenize('— Чол, мен лайлакларнинг бошлиғиман, — дебди.')`, filtered to `w:true`, gives `['Чол','мен','лайлакларнинг','бошлиғиман','дебди']`.
  - `tokenize('«Ұр, тоқпағым, ұр!»')`, filtered to words, gives `['Ұр','тоқпағым','ұр']`.
  - Hyphenated words stay one token: `'кедей-кепшік'` → one word. Words with Uzbek `ʼ` or `'` inside also stay one token: `"ма'лум"` → one word.
  - Tatar/Kazakh letters are word letters: `'җиләк һәм ңәәөүұқғі'` → 3 words.
  - Joining all `t` values gives back the input exactly (property check over the 4 sample strings).
  - In `schema.test.ts`: a minimal valid `Tale` parses. A `Unit` with `from > to` fails (`.refine`). `QuizItem.answer` outside `options` fails.
- [ ] **Step 2:** Run `npx vitest run tests/unit/tokenize.test.ts tests/unit/schema.test.ts` → FAIL (modules missing).
- [ ] **Step 3:** Implement. Tokenizer approach: one regex over Unicode letter classes `/[\p{L}\p{M}]+(?:[-'ʼ’][\p{L}\p{M}]+)*/gu` for words. Everything between matches becomes `w:false` tokens.
- [ ] **Step 4:** Run the same command → PASS.
- [ ] **Step 5:** Commit: `feat(content): schema, peoples and tokenizer`.

---

### Task 3: Extract tales from the .docx files

**Files:**
- Create: `content/sources.ts`, `scripts/extract.ts`, `content/raw/*.json` (generated)
- Test: `tests/unit/extract.test.ts`

**Interfaces:**
- Consumes: `People` from Task 2.
- Produces: `RawTale = { slug: string; people: People; title: string; paragraphs: string[]; collectorNote?: string }`, written to `content/raw/<slug>.json`. `extractFile(path: string, spec: SourceSpec): Promise<RawTale[]>`, where `SourceSpec = { file: string; people: People; tales: { title: string; slug: string; match: string }[] }`.

The `sources.ts` table holds exact `match` = a title paragraph as it appears in the file, compared after trim and after stripping a leading `^\d+\.\s*`:

| people | match | slug |
|---|---|---|
| kz | Ұр, Тоқпақ! | kz-ur-toqpaq |
| kz | Тазша бала мен қырық өтірік | kz-tazsha-bala |
| kz | Аяз би ертегісі | kz-ayaz-bi |
| kz | Қарлығаштың құйрығы неге айыр? | kz-qarlygash |
| kz | Алтын сақа | kz-altyn-saqa |
| uz | Ур, Туқмоқ! | uz-ur-tuqmoq |
| uz | Лайлак  билан тулки (two spaces in source; compare whitespace-collapsed) | uz-laylak-tulki |
| uz | Олтин Тавруз (display title: «Олтин Тарвуз») | uz-oltin-tarvuz |
| uz | Хунарли йигит (display title: «Ҳунарли йигит») | uz-hunarli-yigit |
| uz | Кийик билан Кади | uz-kiyik-kadi |
| tt | Алтын канатлы кош | tt-altyn-kanatly-kosh |
| tt | Өч бүләк | tt-och-bulak |
| tt | Үги кыз | tt-ugi-kyz |
| tt | Баянсылу - Кузы Көрпә (display: «Баянсылу — Кузы Көрпә») | tt-bayansylu |
| tt | Алтын балык | tt-altyn-balyk |
| kg | Чыныбек | kg-chynybek |
| kg | ҮЧ БИР ТУУГАН (display: «Үч бир тууган») | kg-uch-bir-tuugan |
| kg | УМДУУ КАРЫЯ (display: «Умдуу карыя») | kg-umduu-karyya |
| kg | АКЫЛ, БАКТЫЛУУЛУК, БАЙЛЫК (display: «Акыл, бактылуулук, байлык») | kg-akyl-bakyt-baylyk |
| kg | ТУПОЙ ДЖИГИТ ЖАНА СУЛУУ АЯЛ (display: placeholder; final title chosen in review) | kg-akyldy-kelin |

File-level heading paragraphs («Өзбек халық ертегілері», «Татар халық ертегілері») are dropped. Tatar paragraphs fully wrapped in `(...)` and containing `язып алынды` become `collectorNote`. In the Kyrgyz file, a single docx paragraph holds several lines: split on `\n` into separate paragraphs.

- [ ] **Step 1: Write failing test** `tests/unit/extract.test.ts`, which runs over the real files in the repo root:
  - It finds 20 tales, 5 per people, and every slug in the table appears exactly once.
  - `kz-ur-toqpaq.paragraphs[0]` starts with `Бұрынғы өткен заманда бір шал мен кемпір болыпты.`
  - `uz-ur-tuqmoq.paragraphs[0]` starts with `Бир бор экан, бир йўқ экан`.
  - `tt-bayansylu.collectorNote` contains `Омск өлкәсе`, and no paragraph of `tt-bayansylu` contains `язып алынды`.
  - `kg-chynybek.paragraphs.length` > 5, so the line split worked.
  - No tale has an empty paragraph.
- [ ] **Step 2:** Run `npx vitest run tests/unit/extract.test.ts` → FAIL.
- [ ] **Step 3:** Implement `extractFile` with `mammoth.extractRawText` (paragraphs = split on `\n\n`, then `\n` for kg, then trim and drop empties), plus a CLI `scripts/extract.ts` that writes `content/raw/<slug>.json` for every source.
- [ ] **Step 4:** Run the test → PASS. Run `npm run extract` → 20 files in `content/raw/`.
- [ ] **Step 5:** Commit: `feat(content): extract 20 tales from docx sources`.

---

### Task 4: Prepare drafts with Claude

**Files:**
- Create: `scripts/prepare/llm.ts`, `scripts/prepare/prompts.ts`, `scripts/prepare/prepare-tale.ts`, `scripts/prepare/index.ts`
- Test: `tests/unit/prepare-tale.test.ts`

**Interfaces:**
- Consumes: `RawTale` (Task 3), `tokenize`, schemas (Task 2).
- Produces:
  - `interface LlmClient { parse<T>(args: { system: string; user: string; schema: z.ZodType<T> }): Promise<T> }`
  - `anthropicLlm(): LlmClient`: wraps `client.messages.parse({ model: 'claude-opus-5-5', max_tokens: 16000, system, messages:[{role:'user',content:user}], output_config:{ effort:'high', format: zodOutputFormat(schema) } })`. It throws if `stop_reason === 'refusal'` or `parsed_output` is null.
  - `DraftTale = { slug; people; title; titleKk; titleSuggestion?: string; readingMinutes; collectorNote?; paragraphs: { text: string; tokens: Token[]; kk?: string }[]; short?: string[]; units: Unit[]; hidden: Hidden[]; secrets: Secret[]; quiz: QuizItem[]; know: { query: string; textKk: string }[]; fixes: { para: number; original: string; fixed: string; reason: string }[] }`, written to `content/draft/<slug>.json`.
  - `DraftGlossary = Record<string, Omit<GlossaryEntry,'verified'>>`, written to `content/draft/glossary.json` (merged across tales; lemma id = `${people}:${lemma.toLowerCase()}`).
  - `prepareTale(raw: RawTale, llm: LlmClient, glossary: DraftGlossary): Promise<{ draft: DraftTale; newEntries: DraftGlossary }>`
  - CLI: `npm run prepare -- [--only <slug>] [--force]`. It skips tales whose draft exists unless `--force`, and saves after each tale so the run can resume.

Calls inside `prepareTale` (each one is an `llm.parse` with its own zod schema; batches of paragraphs of at most ~3,000 characters):
1. `kg` only, **fixes**: return only clear machine-translation errors (Russian words, foreign-script characters, meaningless phrases) as `{para, original, fixed, reason}`. Never change plot or style. The fixed text is applied to the paragraph before tokenizing; the original stays in `fixes` for review. For `kg-akyldy-kelin`, also return a suggested Kyrgyz title as `titleSuggestion`.
2. **Lemmas and units:** for each paragraph, send the list of word tokens with their indexes. Get back `{ index, lemma }[]` for every word, plus phrase/proverb units `{ para, from, to, lemma, kind }`.
3. **Glossary entries** for lemmas not yet in `glossary`: kk/uz/tt/kg equivalents, `meaningKk` (≤ 15 words, for a 10-year-old), `cognate`, `key` (30–40 per tale), `grammarNote?`, `proverbKk?`.
4. Non-`kz` tales: **paragraph translations** into Kazakh (`kk`).
5. Tales over 12,000 characters (`kz-tazsha-bala`, `kz-ayaz-bi`): **short version** of 6–10 paragraphs in the original language.
6. **Extras:** `titleKk`, 3–5 `quiz` items (comparison questions in Kazakh), 3–5 `hidden` suggestions (`para`, `after`, `icon` emoji, `nameKk`), 1–3 `secrets` (`toSlug` chosen from the 20 slugs, preferring the spec's examples: kz-ur-toqpaq↔uz-ur-tuqmoq; uz-ur-tuqmoq→uz-oltin-tarvuz→uz-laylak-tulki; kz-altyn-saqa→tt-altyn-balyk→tt-altyn-kanatly-kosh; kz-ayaz-bi→kg-umduu-karyya; kg-chynybek→kg-akyldy-kelin), and 1–2 `know` suggestions (an English Wikimedia Commons search query + `textKk`).
`readingMinutes` = `ceil(wordCount / 90)`, computed locally.
`twinOf` is set locally: `kz-ur-toqpaq` ↔ `uz-ur-tuqmoq`.

- [ ] **Step 1: Write failing tests** with a `fakeLlm` that returns canned objects keyed by the schema's description:
  - The draft has `paragraphs[i].tokens` equal to `tokenize(text)`, and every `w:true` token has a `lemmaId` that exists in `glossary ∪ newEntries`.
  - A `kg` raw paragraph containing `сокол` with a fake fix → `→ шумкар` produces a paragraph text with `шумкар`, and `fixes[0].original` contains `сокол`.
  - For a `kz` tale, no translation call is made (spy counts calls by schema).
  - A raw tale of 13,000 chars gets `short`, and one of 5,000 chars does not.
  - `readingMinutes` for 900 words = 10.
  - Lemmas already in the incoming glossary are not requested again.
  - The CLI helper `shouldSkip(slug, force)` returns true when the draft file exists and `force` is false.
- [ ] **Step 2:** Run `npx vitest run tests/unit/prepare-tale.test.ts` → FAIL.
- [ ] **Step 3:** Implement `llm.ts`, `prompts.ts` (system prompts written in English; every output field meant for children is written in Kazakh), `prepare-tale.ts` and `index.ts`.
- [ ] **Step 4:** Run the tests → PASS.
- [ ] **Step 5:** Live run on one tale: `npm run prepare -- --only uz-ur-tuqmoq` → `content/draft/uz-ur-tuqmoq.json` exists and passes `DraftTale` schema parse. Spot-check that `тузоқ` has kk `тұзақ`. Then run all: `npm run prepare` (long; run in background).
- [ ] **Step 6:** Commit: `feat(content): Claude content preparation pipeline` (include generated drafts).

---

### Task 5: Excel review workbooks (export and read back)

**Files:**
- Create: `scripts/review/export.ts`, `scripts/review/read.ts`, `content/review/**` (generated)
- Test: `tests/unit/review-roundtrip.test.ts`

**Interfaces:**
- Consumes: `DraftTale`, `DraftGlossary` (Task 4).
- Produces: `exportTale(draft: DraftTale, path: string): Promise<void>`, `exportGlossary(g: DraftGlossary, path: string): Promise<void>`, `readTaleReview(path: string): Promise<ReviewedTale>`, `readGlossaryReview(path: string): Promise<Glossary>`, `parseYes(v: unknown): boolean`.
  `ReviewedTale` = `DraftTale` with per-item flags: `paragraphs[i].kkVerified`, `shortVerified`, `quiz[i].verified`, `hidden[i].verified`, `secrets[i].verified`, `know[i].verified` + `know[i].image` + `know[i].credit`, `fixes[i].accepted`, top-level `title` (editable), `warning` (editable), `cover` (optional `src` + `credit`).

Workbook `content/review/tales/<slug>.xlsx`. Sheet names and column headers are Kazakh, exactly:
- «Жалпы»: rows `Атауы` / `Атауы қазақша` / `Ескерту` / `Мұқаба файлы` / `Мұқаба авторы` / `Қысқа нұсқа тексерілді`, with the value in column B.
- «Мәтін»: `№` | `Түпнұсқа` | `Қазақша аударма` | `Тексерілді`
- «Қысқа нұсқа»: `№` | `Мәтін`
- «Тапсырмалар»: `Сұрақ` | `Жауаптар (| арқылы)` | `Дұрыс жауап №` | `Тексерілді`
- «Жасырын»: `Түрі (нысан/құпия)` | `Абзац №` | `Сөзден кейін №` | `Белгі` | `Аты / Қай ертегіге` | `Тексерілді`
- «Біліп ал»: `Іздеу сөзі` | `Сурет файлы` | `Автор, лицензия` | `Мәтін` | `Тексерілді`
- «Түзетулер» (kg only): `Абзац №` | `Бұрын` | `Кейін` | `Себебі` | `Қабылдау`. Default `иә`; these rows get a yellow fill (`FFF3C4`).
`content/review/glossary.xlsx`, sheet «Сөздік»: `id` | `Сөз` | `Халық` | `Түрі` | `Қазақша` | `Өзбекше` | `Татарша` | `Қырғызша` | `Мағынасы` | `Ұқсас` | `Негізгі` | `Грамматика` | `Қазақ мақалы` | `Тексерілді`. Rows where `Негізгі` is yes are sorted first and bold. Header row frozen, wrap text on.
Re-exporting must **not** overwrite an existing workbook: export only creates missing files; `--force` is required to overwrite. Team edits are the source of truth.

- [ ] **Step 1: Write failing tests**:
  - Round trip: export a fixture draft, read it back → the paragraphs, translations and quiz match, and every `verified` flag is false.
  - Then edit cells via exceljs (as Excel would): `Тексерілді` = `TRUE` on para 1, `1` on quiz 0, `Иә` on a glossary row; change the `Қазақша аударма` text; set `Қабылдау` = `жоқ` on a fix. Read back → the flags are true where set, the edited translation text is kept, the fix is rejected, and the rejected fix restores `original` text in that paragraph.
  - `parseYes` table: `true, 'TRUE', 1, '1', 'иә', 'Иә', 'ИӘ', 'yes'` → true; `false, 0, '', null, undefined, 'жоқ'` → false.
  - Export to an existing path without force throws `Review file exists`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/review-roundtrip.test.ts` → FAIL.
- [ ] **Step 3:** Implement with exceljs.
- [ ] **Step 4:** Run → PASS. Run `npm run review:export` → 20 tale workbooks + `glossary.xlsx`.
- [ ] **Step 5:** Commit: `feat(content): Excel review workbooks`.

---

### Task 6: Import, verify and validate content

**Files:**
- Create: `scripts/import.ts`
- Test: `tests/unit/import.test.ts`

**Interfaces:**
- Consumes: `readTaleReview`, `readGlossaryReview` (Task 5), `Tale`, `Glossary` schemas (Task 2).
- Produces: `buildTale(r: ReviewedTale): Tale` (pure), `validateContent(tales: Tale[], glossary: Glossary): string[]` (a list of Kazakh/English error messages; empty = valid), CLI `npm run import` that writes `content/tales/<slug>.json` and `content/glossary.json`, and exits with code 1 and prints the errors if validation fails.

Rules in `buildTale`: `paragraphs[i].kk` only if `kkVerified`. `short` only if `shortVerified` (tokenized). Quiz/hidden/secrets/know only verified rows. Re-tokenize the paragraph text when a fix was rejected or a translation was edited (the text changed). Lemma ids from the draft carry over by token index; tokens whose text changed get no `lemmaId`.
Rules in `validateContent`: every `lemmaId` and `unit.lemmaId` exists in the glossary. Unit/hidden/secret indexes are inside their paragraph. `secret.toSlug` and `twinOf` exist, and `twinOf` is symmetric. Slugs are unique. Every quiz `answer` index is valid.

- [ ] **Step 1: Write failing tests**:
  - A reviewed fixture with one verified and one unverified translation → only para with verified gets `kk`.
  - Unverified short → `short` undefined.
  - A secret pointing to `xx-missing` produces an error containing `xx-missing`.
  - `twinOf` set on only one side produces an error.
  - A token lemmaId missing from the glossary produces an error naming the slug and paragraph.
  - A valid fixture → `[]`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/import.test.ts` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS. Run `npm run import` → `content/tales/*.json` (20) + `content/glossary.json`, exit 0.
- [ ] **Step 5:** Build the e2e fixture set `tests/fixtures/content/`: (a) `uz-ur-tuqmoq` with paragraphs 0–2 verified, glossary entry `uz:тузоқ` (kk тұзақ, kg тузак, tt тозак, uz тузоқ, meaningKk «Аң мен құсты ұстауға арналған ілмек, тор.», cognate, key, verified), one unverified entry `uz:пойламоқ`, a know card; (b) `kz-ur-toqpaq` twin; (c) `tt-ugi-kyz` with nothing verified and `warning: 'Бұл мұңды ертегі'`; (d) `kz-ayaz-bi-long` generated from the real raw Аяз би text with every token linked to one unverified glossary entry. Commit them.
- [ ] **Step 6:** Commit: `feat(content): import and validate reviewed content`.

---

### Task 7: Content loaders for the site

**Files:**
- Create: `src/lib/content.ts`
- Test: `tests/unit/content.test.ts`

**Interfaces:**
- Produces:
  - `TaleSummary = Pick<Tale,'slug'|'people'|'title'|'titleKk'|'readingMinutes'|'warning'|'twinOf'|'cover'> & { hiddenCount: number }`
  - `getAllTales(): Promise<TaleSummary[]>`. Sorted by people order (kz, uz, tt, kg), then by the order in `content/sources.ts`.
  - `getTale(slug: string): Promise<Tale | null>`
  - `getGlossaryFor(tale: Tale): Promise<Glossary>`. Only the entries the tale references, so the page payload stays small.
  - `sozdikqorUrl(kk: string): string`
  - All read from `process.env.CONTENT_DIR ?? 'content'`.

- [ ] **Step 1: Write failing tests** against the fixture dir (`CONTENT_DIR=tests/fixtures/content`):
  - `getAllTales()` order is `kz-ur-toqpaq` before `uz-ur-tuqmoq` before `tt-ugi-kyz`.
  - `getTale('nope')` → null.
  - `getGlossaryFor(uz-ur-tuqmoq)` contains `uz:тузоқ` and nothing unreferenced.
  - `sozdikqorUrl('тұзақ')` === `https://sozdikqor.kz/search?q=%D1%82%D2%B1%D0%B7%D0%B0%D2%9B`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit: `feat(site): content loaders`.

---

### Task 8: Visual foundation: theme, fonts, header, people symbols

**Files:**
- Create/modify: `src/app/globals.css`, `src/app/layout.tsx`, `src/components/Header.tsx`, `src/components/PeopleSymbol.tsx`, `public/ornament.svg`
- Test: `tests/unit/people-symbol.test.tsx`

**Interfaces:**
- Produces: Tailwind theme tokens `--color-paper`, `--color-paper-2`, `--color-ink`, `--color-muted`, `--color-gold`, `--color-kz`, `--color-uz`, `--color-tt`, `--color-kg`. Font variables `--font-tale` (Lora) and `--font-ui` (Nunito) via `next/font/google` with `subsets: ['latin','cyrillic','cyrillic-ext']`. `<PeopleSymbol people size? />` renders an inline SVG emblem (animal silhouette inside an ornament frame, one per people, same dimensions) with `role="img"` and `aria-label` = «Қазақ халқы» / «Өзбек халқы» / «Татар халқы» / «Қырғыз халқы». `<Header />` shows the logo «Ертегі сандығы» and nav link «Ертегілер» (`/`) only; later phases add links.

- [ ] **Step 1: Write failing test:** for each people, `PeopleSymbol` has the right `aria-label`, and all four SVGs share the same `viewBox`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Body background = paper with `ornament.svg` (diamond motif, gold at ≤ 0.10 opacity, as in mock v3). Set `<html lang="kk">`, and page title «Ертегі сандығы».
- [ ] **Step 4:** Run → PASS. Run `npm run build` → succeeds.
- [ ] **Step 5:** Commit: `feat(site): theme, fonts, header and people symbols`.

---

### Task 9: Catalog page

**Files:**
- Create/modify: `src/app/page.tsx`, `src/components/Hero.tsx`, `src/components/PeopleFilter.tsx`, `src/components/TaleCover.tsx`
- Test: `tests/e2e/catalog.spec.ts`

**Interfaces:**
- Consumes: `getAllTales` (Task 7), `PeopleSymbol`, `PEOPLE_INFO`.
- Produces: route `/` with query `?halyq=kz|uz|tt|kg`.

Content (exact copy): hero title «Төрт халық — бір ертегі әлемі». Subtitle «Қазақ, өзбек, татар және қырғыз ертегілерін оқы, сөздерін салыстыр, жасырын құпияларды тап.». Button «Оқуды бастау →» (scrolls to the catalog). Filter chips: «Барлығы», «Қазақ», «Өзбек», «Татар», «Қырғыз», each with its `PeopleSymbol`. Section title «Ертегілер». Cover card: 2:3, gold inner frame, people chip top-left, «👯 егізі бар» chip top-right when `twinOf`, title in Lora, footer `⏱ {n} мин` and `{hiddenCount} құпия` (hide the count when 0), and the warning text as a small chip when `warning`. With no `cover.src`, show a placeholder: paper-2 background, a large `PeopleSymbol` and the ornament. The hero background is a CSS gradient with the ornament (no photo in phase 1). The whole card is a link to `/ertegi/{slug}`.

- [ ] **Step 1: Write failing e2e** (webServer runs `next build && next start` with `CONTENT_DIR=tests/fixtures/content`):
  - `/` shows 3 cover links.
  - Clicking «Өзбек» → URL has `?halyq=uz` and exactly 1 cover («Ур, Туқмоқ!») is visible.
  - The `uz-ur-tuqmoq` card shows «егізі бар».
  - The `tt-ugi-kyz` card shows «Бұл мұңды ертегі».
  - At 360px width the grid has 2 columns, with no horizontal scroll (`scrollWidth <= clientWidth`).
  - The page has no element with text matching `/🇰🇿|🇺🇿|🇹🇹|🇰🇬/`.
- [ ] **Step 2:** Run `npx playwright test tests/e2e/catalog.spec.ts` → FAIL.
- [ ] **Step 3:** Implement (server components; the filter is links, no client JS needed).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit: `feat(site): tale catalog with people filter`.

---

### Task 10: Reading page, word popup and translations

**Files:**
- Create: `src/app/ertegi/[slug]/page.tsx`, `src/components/TaleText.tsx` (client), `src/components/WordPopup.tsx` (client), `src/components/KnowCard.tsx`
- Test: `tests/unit/word-popup.test.tsx`, `tests/e2e/reader.spec.ts`

**Interfaces:**
- Consumes: `getTale`, `getGlossaryFor`, `sozdikqorUrl` (Task 7), `PEOPLE_INFO`.
- Produces: route `/ertegi/[slug]` (statically generated via `generateStaticParams` from `getAllTales`). `<WordPopup entry={GlossaryEntry | null} surface={string} people onClose />`.

Behaviour (exact copy):
- Header block: title (Lora), «{Өзбек} халық ертегісі», with the people name in genitive form: Қазақ/Өзбек/Татар/Қырғыз + « халық ертегісі». Below it, `titleKk` in muted text when the tale is not `kz`. The warning chip shows when `warning` is set. `collectorNote` appears at the end in small muted text.
- If `short` exists: a toggle with «Қысқа нұсқа» (default) and «Толық мәтін».
- Each `w:true` token is a `<button>` styled as text. A token whose entry is `key && cognate && verified` has a 2.5px bottom border in the people colour. Phrase/proverb units are wrapped in a span with a dotted underline; clicking any word inside a unit opens the unit's entry.
- Paragraphs with `kk` get a small button «қазақшасы» that toggles the translation below the paragraph (italic, muted). A page-level toggle «Барлығын қазақша көрсету» appears only if at least one paragraph has `kk`. No translation buttons for `kz` tales.
- Legend under the text, shown only if at least one cognate is underlined: «— қазақшаға ұқсас сөз».
- WordPopup, verified entry: the heading is the surface word, then a table with rows in order «Қазақша» (bold), «Қырғызша», «Татарша», «Өзбекше», then `meaningKk` in a paper box. `grammarNote` shows as «Байқадың ба? {note}». `proverbKk` shows as «Қазақша мақал: {proverbKk}». Link «Толығырақ → Сөздікқор».
- WordPopup, unverified entry or missing entry: the heading, then «Қазақша: {kk}» if an entry exists, the Sozdikqor link (missing entry → the lowercased surface word as query), and the label «тексерілуде».
- Popup: `role="dialog"`, `aria-label` = the word, close button «Жабу», closes on Escape and on outside click, and focus returns to the word. At width < 640px it is a bottom sheet (fixed, full width, max-height 70vh, scrollable). Otherwise it is anchored under the word and kept inside the viewport.
- «Біліп ал» cards (only verified `know`): image, `textKk`, credit line «Фото: {credit}». In a side column on ≥ 1024px, below the text on smaller screens. No sidebar at all when `know` is empty.
- No hidden objects, secrets or quiz rendering in this phase. The data is loaded but not shown (phase 2).

- [ ] **Step 1: Write failing unit tests** (`word-popup.test.tsx`):
  - A verified `uz:тузоқ` popup renders rows in the order Қазақша, Қырғызша, Татарша, Өзбекше, with values тұзақ, тузак, тозак, тузоқ. The link href equals `sozdikqorUrl('тұзақ')` and has `rel="noopener noreferrer"`.
  - An unverified entry renders «тексерілуде» and does not render «Қырғызша».
  - A `null` entry with surface `Пойлаб` links to `q=пойлаб`.
- [ ] **Step 2: Write failing e2e** (`reader.spec.ts`, fixture content):
  - `/ertegi/uz-ur-tuqmoq`: clicking the word «тузоқ» opens a dialog containing «тұзақ». Escape closes it.
  - Paragraph 1 has «қазақшасы». Clicking it shows the Kazakh text.
  - The word «тузоқ» has a coloured bottom border, and the legend is visible.
  - `popup fits on 360px screen`: at 360×740, after clicking «тузоқ», the dialog's bounding box is inside the viewport and «Жабу» is clickable.
  - `unverified tale shows no dead buttons`: `/ertegi/tt-ugi-kyz` has 0 «қазақшасы» buttons, no «Барлығын қазақша көрсету», no «Қысқа нұсқа», and no «Біліп ал». Clicking any word opens a popup with «тексерілуде».
  - `long tale stays responsive`: `/ertegi/kz-ayaz-bi-long`. The time from clicking the 2000th word button to the dialog being visible is under 500 ms.
  - `/ertegi/nope` returns 404.
- [ ] **Step 3:** Run `npx vitest run tests/unit/word-popup.test.tsx` and `npx playwright test tests/e2e/reader.spec.ts` → FAIL.
- [ ] **Step 4:** Implement. One popup instance per page with event delegation on the text container (a `data-i` index on each button), not one listener per word, so the long tale stays fast.
- [ ] **Step 5:** Run both → PASS.
- [ ] **Step 6:** Commit: `feat(site): reading page with word popup and translations`.

---

### Task 11: Quality pass and first deploy

**Files:**
- Modify: as needed from audit findings
- Create: `README.md` (Kazakh: how to run extract/prepare/review/import, how to edit Excel, how to deploy)

- [ ] **Step 1:** Run the `accessibility` skill audit on `/` and `/ertegi/uz-ur-tuqmoq`, and the `web-design-guidelines` review on `src/components/**`. Fix every WCAG 2.2 AA failure (contrast of muted text on paper, focus rings, button names).
- [ ] **Step 2:** Run the full suite: `npm test && npx playwright test` → all PASS. Run `npm run build` against the real `content/` → succeeds with 20 tale pages.
- [ ] **Step 3:** Write `README.md`.
- [ ] **Step 4:** Commit: `docs: README; fix a11y findings`.
- [ ] **Step 5 (needs the user):** The user creates a free Vercel account and runs `npx vercel login` themselves. Then `npx vercel --prod` from the repo root, with env `CONTENT_DIR=content`. Expected: a public URL that serves the catalog. No API key is needed in this phase.

---

## Follow-up plans (written after phase 1 ships)

- Phase 2: Supabase, admin/teacher invites, class codes, numbered students with names only in the teacher's browser, points, hidden objects, secrets, quiz, word box, leaderboard, badges, pre/post test.
- Phase 3: Mascot (`/api/komekshi`, `claude-haiku-5-5`, button-only, limits).
- Phase 4: «Ертегі әлемі» map, «Жоба туралы» + SDG page, AI covers for all 20 tales, final polish, pilot.

## Team work running alongside phase 1 (not code)

- Review `content/review/tales/*.xlsx` and `glossary.xlsx`. The minimum for a good phase-1 demo is «Ур, Туқмоқ!» and «Ұр, Тоқпақ!» fully verified.
- Accept or reject the Kyrgyz fixes in the «Түзетулер» sheets and choose the new title for `kg-akyldy-kelin`.
- Decide who pays for the Claude API key (needed for Task 4).
