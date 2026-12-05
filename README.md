# Ertegi Sandygy («Ертегі сандығы», "The Tale Chest")

**English** · [Қазақша](README.kk.md)

Folk tales of four Turkic peoples — Kazakh, Uzbek, Tatar and Kyrgyz — on one website. A child reads a tale in its
original language, taps any word and sees it in Kazakh, Kyrgyz, Tatar and Uzbek. The site is for pupils aged 9–12
(grades 5–6) and their teachers, and is the product of the school research project «Қазіргі таңда мектеп
оқушыларына қазақ тілін үйретудің тиімді жолдары» ("Effective ways of teaching the Kazakh language to school pupils
today").

The site interface is in Kazakh.

Main rule: AI-prepared text, translations and dictionary meanings are **not shown as fact until the team has checked
them in Excel**.

**Features**

- Tale catalogue with a people filter, a reading page with a word popup, «Біліп ал» (Did you know?) cards.
- Class login for pupils (class code, number, secret word), a teacher page (classes, printable login cards, results)
  and an admin page.
- Game: points, hidden objects, secrets, questions, word chest, class rating, badges.
- Pre/post test whose results go into the research project.
- «Ақылды үкі» (Wise Owl): the child retells a finished tale in Kazakh and gets short, kind feedback from Claude,
  within strict daily limits. Nothing the child writes is stored.
- «Ертегі әлемі» (World of Tales): an illustrated map whose lands colour in as the child reads each people's tales.
- «Жоба туралы» (About the project).
- Day and night themes, a calm küy (music button, never starts by itself) and a 3D steppe with a yurt on the home
  page (three.js, with a picture fallback for weak devices).

Live site: https://ertegi-sandygy.vercel.app

## Screenshots

![Intro: the disc, «Дыбыссыз бастау» (start without sound), the camera flies down from the sky to the yurt](docs/media/intro.webp)

| Day | Night |
|---|---|
| ![Home page by day: 3D steppe with a yurt](docs/media/home-day.jpg) | ![Home page at night: moon, stars, lit yurt](docs/media/home-night.jpg) |
| ![Reading page: tap a word to see it in four languages](docs/media/reading.jpg) | ![Tale catalogue, night theme](docs/media/catalog-night.jpg) |

| World of Tales | Phone |
|---|---|
| ![The «Ертегі әлемі» map](docs/media/alem.jpg) | <img src="docs/media/phone-night.jpg" alt="Home page on a phone, night" width="260"> |

**Stack:** Next.js 16 (App Router), TypeScript, Tailwind CSS 4, Supabase (Postgres, server-side only), Anthropic
Claude API, Vitest, Playwright, Vercel.

## Install

Requires Node.js (latest LTS).

```
npm install
```

## Run locally

```
npm run dev
```

Then open http://localhost:3000. Tales are read from `content/tales`. If the folder is empty, the site shows
«Ертегілер әзірге жоқ.» ("No tales yet") — that is not an error.

To try it with the bundled test tales:

PowerShell (Windows):

```
$env:CONTENT_DIR="tests/fixtures/content"; npm run dev
```

Git Bash / macOS / Linux:

```
CONTENT_DIR=tests/fixtures/content npm run dev
```

In PowerShell `$env:CONTENT_DIR` lasts until the terminal window is closed. To go back to the real content:
`Remove-Item Env:CONTENT_DIR` (or open a new terminal).

## Content pipeline (step by step)

The source files (`.docx`) are in the repository root; do not move them.

1. **Extract** — splits the tales out of the docx files (`content/raw`).
   ```
   npm run extract
   ```
2. **AI preparation** — Claude writes each tale's Kazakh translation, dictionary, questions, etc. (`content/draft`).
   This step **costs money** and needs an API key. Three ways to provide it:
   - create a `.env` file in the project root (from `.env.example`) with `ANTHROPIC_API_KEY=…` —
     `npm run content:prepare` reads it;
   - PowerShell: `$env:ANTHROPIC_API_KEY="…"`, then `npm run content:prepare` in the same window;
   - or `ant auth login`.

   `.env` is never sent to git or Vercel.
   Try one tale first:
   ```
   npm run content:prepare -- --only uz-ur-tuqmoq
   ```
   If it looks good, run all: `npm run content:prepare`. Finished tales are skipped; add `-- --force` to redo them.
   - Token counts are printed per request, per tale and for the whole run.
   - Claude's answers are cached in `content/.llm-cache/`. If a run stops with an error, run it again: answers already
     received are **not paid for again**. For an uncached request: `-- --no-cache`.
3. **Export to Excel** — creates the files the team reviews: `content/review/tales/*.xlsx` (one per tale) and
   `content/review/glossary.xlsx`.
   ```
   npm run review:export
   ```
   Tales can be prepared in batches: re-running `npm run review:export` leaves existing workbooks untouched, adds a
   file for each new tale, and only **appends new words** to `glossary.xlsx` (the team's edits are kept).
   `-- --force` rewrites every file — the team's edits are **lost**.
4. **The team reviews in Excel.**
   - Write **иә** (yes) in the **«Тексерілді»** (Checked) column at the end of each row. Rows without it are not
     published.
   - **«Жалпы»** (General) sheet: **«Атауы»** is the tale's original title. **«ЖИ ұсынған атау»** (AI-suggested
     title) is read-only: copy it to «Атауы» if you like it. After checking **«Атауы қазақша»** (Kazakh title), write
     **иә** in **«Атауы қазақша тексерілді»** — otherwise the Kazakh title is not shown. Sad tales have a prefilled
     **«Ескерту»** (warning); delete it if not needed.
   - Edit the **«Қазақша аударма»** (Kazakh translation) column if needed.
   - The **«Түзетулер»** (Corrections) sheet lists corrections to the Kyrgyz text. To reject one, write **жоқ** (no)
     in **«Қабылдау»** (Accept). If you edit the **«Кейін»** (After) text, your version is published.
   - On the **«Жасырын»** (Hidden) sheet the **«Сөз»** (Word) column is read-only: the position is set by
     **«Сөзден кейін №»** (after word no.).
   - **Do not change** the **«Түпнұсқа»** (Original) column: it is compared with the draft and the import fails if it
     changed ("re-export the workbook").
   - **Never delete** the header row or sheet names, and do not reorder columns.
5. **Import** — turns the checked rows into the site's data (`content/tales` and `content/glossary.json`).
   ```
   npm run import
   ```
   If some tales are not prepared yet, "twin" and secret links pointing to them are dropped for now (with a warning);
   re-run the import once they are added.
6. **Rebuild** the site with the new content.
   ```
   npm run build
   npm run start
   ```
   If `content/tales` is empty, `npm run build` warns: such a site is **empty**.

## Tests

```
npm test
npx playwright test
```

`npm test` runs the fast unit tests (Vitest). `npx playwright test` runs the browser tests; they build the site
themselves and use the test tales in `tests/fixtures/content` and an in-memory class store. Tests never call Claude
and cost nothing.

## Deploying to Vercel

> **Important:** if you deploy before running `npm run import`, the site is **empty**. Import first and check that
> `content/tales` and `content/glossary.json` exist.

1. Create a free Vercel account.
2. Log in from the terminal: `npx vercel login`.
3. From the project root: `npx vercel --prod`.

`.vercelignore` keeps `.env`, docx files, drafts, Excel files, the cache, `docs/` and `tests/` out of the upload.

## Note

`public/know/test-laylak.jpg` is a placeholder used only by the test data. The real «Біліп ал» pictures and their
credits are listed in Excel (the «Біліп ал» sheet).

## Class section setup

The class section (teacher page, pupil login) uses a Supabase database. Without it the site works as before and the
class section says «Сынып бөлімі әлі қосылмаған.» ("The class section is not set up yet").

1. Create a free project at supabase.com.
2. From Project Settings -> API copy three values: URL, publishable key, secret key. Copy `.env.example` to `.env`
   and fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`.
   Put the site address in `NEXT_PUBLIC_SITE_URL` (for example `http://localhost:3000`); required on the live site.
3. Generate `SESSION_SECRET` (PowerShell):
   ```
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Put the output into `.env` as `SESSION_SECRET=`.
4. Put the admin's e-mail in `ADMIN_EMAILS` (comma-separated for several). Only the admin invites teachers.
5. Create the tables. `supabase/migrations/` has five files; run them in this order:
   1. `20261129000000_synyp.sql` (class section)
   2. `20261129000100_service_role_grants.sql` (server privileges)
   3. `20261129000200_oiyn.sql` (game: points, badges, words, test)
   4. `20261129000300_rate.sql` (login rate limiting)
   5. `20261130000000_uki.sql` (Wise Owl: AI call counts and limits)

   Either paste each file into the Supabase SQL Editor and press Run (**once** per file), or (PowerShell):
   ```
   npx supabase link
   npx supabase db push
   ```
6. In Supabase, Authentication -> URL Configuration: set Site URL to the site address (`http://localhost:3000` for
   local work, the default) and add `<site address>/auth/session**` to Redirect URLs.
7. In Authentication -> Sign In / Providers turn off "Allow new users to sign up", so only the admin can invite
   teachers. Keep "Confirm email" on.
8. No e-mail template changes are needed: Supabase's default "Invite user" and "Reset password" e-mails lead to the
   site's `/auth/session` page, which finishes the sign-in. Supabase's free mail sends only a few e-mails per hour;
   for many teachers connect your own SMTP server (Authentication -> Emails -> SMTP). Then you can also edit the
   templates; with this link the site's `/auth/confirm` page works too (add `<site>/auth/confirm**` to Redirect URLs):
   ```
   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/mugalim/qupiya-soz
   ```
   (`type=recovery` in the "Reset password" template.)
9. Check everything (PowerShell):
   ```
   npm run db:check
   ```

### First admin

Put your e-mail in `ADMIN_EMAILS`, then either:

- Supabase -> Authentication -> Users -> Add user -> Send invitation, open the e-mail and set a password; or
- Authentication -> Users -> Add user -> Create new user with an e-mail and password and "Auto Confirm User" ticked.

Then sign in at `/mugalim/kiru`. Invite further teachers from `/admin`. Only teachers invited from `/admin` (and
admins in `ADMIN_EMAILS`) can open classes. If a teacher forgets the password, the admin presses
«Құпия сөзді қалпына келтіру» (Reset password) next to that teacher on `/admin`.

### How a teacher uses it

1. The teacher signs in, opens a class (e.g. `5Б`) and types the pupils' names.
2. Names are stored only on that computer and never sent to the server.
3. Save the list to a file (e.g. `synyp-5B.json`) so the names are not lost.
4. Print the login cards: each has the class code, a number and a secret word.
5. Pupils sign in at `/kiru` with the class code, their number and secret word.

### Game and test

- Points and badges are computed **on the server**; a child cannot change them in the browser.
- The test questions are ready: `content/tests/v1.json` is in the repository; there is **no need** to generate it.
- `npm run test:build` is for the project team only. If the dictionary changes, the questions may be regenerated only
  **before the first lesson**, before any class has taken the test (PowerShell):
  ```
  npm run test:build -- --force
  ```
  Once a class has taken the test, **do not re-run it**: the questions would change and break earlier results.
- On first login a child takes the pre-test; until then tales can be read but the game is closed.
- The teacher opens the post-test with «Соңғы тестті ашу» (Open the final test) on the class page; pupils then see a
  «Тест» link in the header.
- Results are on the class page and can be downloaded with «Excel/CSV файлына жүктеу» (Download as Excel/CSV).
  Pupils' names stay on the teacher's computer only.

### Wise Owl («Ақылды үкі»)

After a pupil finishes a tale and presses «Оқып болдым» (I've finished reading), the Wise Owl appears at the end of
the tale. The child retells the tale in Kazakh in 2–3 sentences and the owl (Claude Haiku) gives kind feedback: did
they understand, what they wrote well, at most two language mistakes and a corrected version. Neither the child's
text nor the answer is stored.

1. Run `supabase/migrations/20261130000000_uki.sql` once in the SQL Editor.
2. The owl works only when `ANTHROPIC_API_KEY` is set: locally in `.env`; on the live site add `ANTHROPIC_API_KEY`
   (Sensitive) in Vercel -> Settings -> Environment Variables and redeploy:
   ```
   npx vercel --prod
   ```
   Without the key the owl is hidden and nothing is spent. Paste the key as plain text: invisible or curly characters
   copied from a messenger make every call fail (the server log then says `bad-key-chars`).
3. Limits: 5 per pupil per day and 150 per class per day (the teacher can only lower them on the class page); 500 per
   day and 5 USD per month for the whole site (the admin changes them on `/admin`, where the cost is shown too).
4. One answer costs about 0.0004–0.0005 USD (measured; mostly the tale text).

### World of Tales map

- The map on `/alem` is one picture: `public/alem/karta.jpg` (3:2, at most 400 KB; a test checks it). The original is
  kept in `suretter-original/`.
- The lands sit in four equal quarters: top-left — the Volga (Tatar), top-right — the Kazakh steppe, bottom-left —
  Uzbek garden cities, bottom-right — Ala-Too (Kyrgyz).
- The picture is shown grey; each land colours in as a logged-in child reads that people's tales (logged out: fully
  coloured).
- If a land sits outside its quarter after replacing the picture, adjust `REGIONS` in
  `src/components/alem/regions.ts` and `EDGE_BLUR` in `AlemMap.tsx`.
- The Gemini prompt is at the end of `docs/superpowers/plans/2026-11-30-kezen-4.md`.

### Vercel environment variables

In Vercel -> Project Settings -> Environment Variables add all of the values above: `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SESSION_SECRET`, `ADMIN_EMAILS`,
`NEXT_PUBLIC_SITE_URL`, and `ANTHROPIC_API_KEY` for the owl.

Values starting with `NEXT_PUBLIC_` are written into the code at build time; after changing them in Vercel, redeploy
(Deployments -> Redeploy).

The secret key, `SESSION_SECRET` and `ANTHROPIC_API_KEY` are server-only: never name them `NEXT_PUBLIC_` and never
upload them to GitHub.
