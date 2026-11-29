# Phase 2a — Class, Student Login and Teacher Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A teacher invited by the admin signs in, opens a class, prints login cards, and the children log in with class code → number → secret word, while children's names never leave the teacher's or child's own browser.

**Architecture:** Supabase (cloud project, no Docker on this machine) holds teachers, classes, students and failed-login counts. Only the Next.js server touches the database, with the secret key. RLS is on for every table and there are no `anon`/`authenticated` policies, so the public keys can read nothing. Teachers use Supabase Auth (email + password, invite only). Students do not use Supabase Auth: the server checks the secret word and sets its own signed, httpOnly cookie. All database access goes through a `Store` interface with an in-memory implementation, so unit tests and Playwright never need a live database. Tale pages stay static: the header learns who is logged in from `GET /api/men` on the client.

**Tech Stack:** existing Next.js 16.4 / TypeScript / Tailwind 4 / zod 4 / vitest 5 / Playwright 1.65, plus `@supabase/supabase-js` and `@supabase/ssr` (pin exact versions, commit the lockfile) and `idb-keyval` (teacher's local name list). Node `crypto` for scrypt and HMAC; no other auth library.

**Spec:** `docs/superpowers/specs/2026-11-28-ertegi-sandygy-design.md`, sections 4.3 (`/kiru`, `/mugalim`), 6 (оқушы, сынып, мұғалім), 9 (дерекқор), 10 (phase 2). Phase 2b (points, hidden objects, secrets, quizzes, Сөз сандығы, rating, badges, pre/post test) is a separate plan that builds on this one.

## Global Constraints

- All user-facing text is Kazakh (Cyrillic); copy strings in this plan are exact.
- **No child's name on the server, ever.** Names live only in the teacher's browser (IndexedDB) and in the child's own browser (localStorage, removed by «Шығу»). Server tables hold class and number only. No name, label or number is sent to any AI.
- Server stores only the teacher's e-mail as personal data.
- Student label format: `<class name>-<number, two digits>`, e.g. `5Б-07`.
- Secret word format: `<word>-<two digits 10–99>`, e.g. `бота-47`. Words use only letters that exist on a Russian keyboard (school computers may lack a Kazakh layout); word list in Task 2.
- Class code: Latin capitals, e.g. `ALMA-5B`. Input is case-insensitive and ignores surrounding spaces.
- A student session ends after **30 minutes** without activity, on «Шығу», and when the teacher presses «Барлық құрылғылардан шығару».
- 5 wrong secret words for one student within 10 minutes lock that student's login for the rest of those 10 minutes.
- **Only the admin invites teachers**; nobody can sign up as a teacher alone. Admin = an e-mail listed in `ADMIN_EMAILS`.
- `npm run build` and the reading pages must work with **no Supabase env vars set**; class features then show «Сынып бөлімі әлі қосылмаған.»
- The secret key (`SUPABASE_SECRET_KEY`) and `SESSION_SECRET` are server-only: never `NEXT_PUBLIC_`, never imported from a client component (use `server-only`).
- Supabase docs change: before writing Supabase client/auth code, fetch `https://supabase.com/docs/guides/auth/server-side/nextjs.md` and follow it (Next.js 16 uses `proxy.ts`, not `middleware.ts`; use `getClaims()` on the server, never `getSession()` for authorization).
- Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Decisions made in this plan (builder's calls, spec §11)

- Students log in through the server (no Supabase Auth for children): simpler, nothing personal at Supabase Auth, and RLS-with-no-policies keeps the public key useless.
- «Бір рет кірген соң құрылғы есте сақтайды» (spec §6) is met by remembering the class code and number in localStorage: after the 30-minute logout the child types only the secret word.
- Plain secret words are shown to the teacher once (class creation, reset) and kept only in the teacher's IndexedDB next to the names, so the cards can be reprinted. The server keeps a scrypt hash.
- E2E runs with `SYNYP_STORE=memory` and a seed file; the live Supabase store is checked by `npm run db:check` against the real project.

## Review Focus

1. **Child types the class code as `alma-5b `, ` Alma 5B` or with a Cyrillic `А`:** it must still be found. Pinned in Task 2 (`normalizeCode`).
2. **Shared school computer:** child A leaves without «Шығу», child B opens the site. B must be asked «Сен 5Б-07-сің бе?» and «Жоқ» must log A out. Pinned in Task 5 (e2e `shared computer asks who you are`).
3. **Teacher opens the page on another computer or after clearing the browser:** names and secret words are gone. The page must say so plainly and offer «Тізімді файлдан жүктеу»; numbers still work. Pinned in Task 8 (`shows numbers and the import button when no local list`).
4. **Guessing secret words:** the 6th try within 10 minutes is refused with «Тым көп қате. 10 минуттан кейін қайталап көр.» even when it is correct. Pinned in Task 3.
5. **No Supabase env (fresh clone, Vercel preview without vars):** build passes, tale pages work, `/kiru` and `/mugalim` show «Сынып бөлімі әлі қосылмаған.» Pinned in Task 1 and Task 5.

---

## File Structure

```
supabase/migrations/20261129000000_synyp.sql   tables, RLS on, grants revoked
src/lib/env.ts                                  server env (zod), synypEnabled()
src/synyp/codes.ts                              codes, labels, secret words, scrypt
src/synyp/store.ts                              Store interface + types
src/synyp/memory-store.ts                       in-memory Store (tests, e2e)
src/synyp/supabase-store.ts                     Store on Supabase (secret key)
src/synyp/get-store.ts                          picks the Store from env
src/synyp/service.ts                            createClass, login, resetSecret, logoutAll …
src/synyp/session.ts                            signed student cookie
src/lib/supabase/server.ts, proxy.ts            teacher auth (@supabase/ssr)
src/synyp/teacher.ts                            getTeacher(), isAdmin()
src/app/api/men/route.ts                        who is logged in (student)
src/app/api/kiru/…                              student login/logout/class lookup
src/app/kiru/page.tsx + components              student login UI
src/components/StudentBadge.tsx, WhoAreYou.tsx  header badge, shared-PC check, idle timer
src/app/mugalim/…                               teacher sign-in, set password, classes, cards
src/app/auth/confirm/route.ts                   invite link → set password
src/app/admin/page.tsx                          invite teachers
src/synyp/local-roster.ts                       teacher's IndexedDB roster (names + secrets)
scripts/db-check.ts                             smoke test against the live project
```

---

### Task 1: Supabase schema, env and the "not connected" fallback

**Files:**
- Create: `supabase/migrations/20261129000000_synyp.sql`, `src/lib/env.ts`, `tests/unit/env.test.ts`
- Modify: `package.json` (deps; script `"db:check": "tsx --env-file-if-exists=.env scripts/db-check.ts"`), `.env.example`, `README.md` (Kazakh section «Сынып бөлімін қосу»)

**Interfaces:**
- Produces: `serverEnv(): { supabaseUrl: string; publishableKey: string; secretKey: string; sessionSecret: string; adminEmails: string[] } | null` (null when any is missing); `synypEnabled(): boolean`; `NOT_CONNECTED = "Сынып бөлімі әлі қосылмаған."`

- [ ] **Step 1: Write the failing test** `tests/unit/env.test.ts`:
  - all five vars set → object with `adminEmails` split on commas, trimmed, lowercased;
  - any one missing or empty → `null`, `synypEnabled()` false;
  - `SESSION_SECRET` shorter than 32 chars → throws `SESSION_SECRET must be at least 32 characters`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/env.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement** `src/lib/env.ts` (import `server-only`). Env names: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SESSION_SECRET`, `ADMIN_EMAILS`. Add them (empty) to `.env.example` with a Kazakh comment each.
- [ ] **Step 4: Write the migration.** Tables (all `uuid` ids `default gen_random_uuid()`, `created_at timestamptz default now()`):
  - `teachers(id uuid primary key references auth.users on delete cascade, email text not null)`
  - `classes(id, teacher_id uuid not null references teachers on delete cascade, code text not null unique, name text not null, student_count int not null check (student_count between 1 and 40), session_version int not null default 1)`
  - `students(id, class_id uuid not null references classes on delete cascade, number int not null check (number between 1 and 40), secret_hash text not null, unique (class_id, number))`
  - `login_failures(id bigint generated always as identity primary key, student_id uuid not null references students on delete cascade, at timestamptz not null default now())` + index `(student_id, at)`
  - `alter table … enable row level security` on all four; `revoke all on all tables in schema public from anon, authenticated;` No policies.
- [ ] **Step 5: Run** `npx vitest run tests/unit/env.test.ts` → PASS; `npm run build` with no Supabase vars → succeeds.
- [ ] **Step 6: README** «Сынып бөлімін қосу»: create a free project at supabase.com (the team does this), copy URL / publishable key / secret key into `.env`, generate `SESSION_SECRET` with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`, apply the migration by pasting the SQL file into the dashboard SQL Editor (or `npx supabase link` + `npx supabase db push`), set Auth → URL configuration Site URL, then `npm run db:check`.
- [ ] **Step 7: Commit** `feat(synyp): Supabase schema and server env`.

### Task 2: Codes, labels, secret words and hashing

**Files:** Create `src/synyp/codes.ts`, `tests/unit/codes.test.ts`

**Interfaces:**
- Produces:
  - `SECRET_WORDS: readonly string[]` = `["аю","барыс","бота","бура","жылан","жолбарыс","марал","нар","сазан","сусар","тай","тиын","арыстан","тоты","маймыл","пил","кит","зебра","лама","панда"]`
  - `makeSecret(rand?: () => number): string` → `word-NN`, NN 10–99
  - `normalizeSecret(s: string): string` (trim, lowercase, spaces/underscores/«–»/«—» → `-`)
  - `makeClassCode(name: string, taken: (c: string) => boolean, rand?: () => number): string` — `<WORD>-<translit(name)>` with WORD from `["ALMA","ANAR","BOTA","TULKI","BURKIT","ARAI","AIDAI","SAMAL"]`; on collision append `2`, `3`, …
  - `translitClassName(name: string): string` (`5Б` → `5B`, `6 А` → `6A`; Cyrillic incl. Kazakh letters → Latin capitals, other chars dropped)
  - `normalizeCode(s: string): string` (trim, uppercase, inner spaces → `-`, Cyrillic look-alikes А В Е К М Н О Р С Т Х → Latin)
  - `studentLabel(className: string, n: number): string` → `5Б-07`
  - `hashSecret(secret: string): Promise<string>` (scrypt, random 16-byte salt, `scrypt$<salt hex>$<hash hex>`), `verifySecret(secret: string, stored: string): Promise<boolean>` (timing-safe; normalizes input first)
- [ ] **Step 1: Tests** — `studentLabel("5Б", 7) === "5Б-07"`; `makeSecret` matches `/^[а-я]+-[1-9]\d$/` and every word uses only `[а-яё]`; `normalizeCode(" alma 5b ") === "ALMA-5B"`; `normalizeCode("АLМА-5В") === "ALMA-5B"` (Cyrillic А, М, В); `makeClassCode("5Б", c => c === "ALMA-5B", () => 0) === "ALMA-5B2"`; `verifySecret("  Бота-47 ", await hashSecret("бота-47"))` true, `"бота-48"` false; two hashes of one secret differ.
- [ ] **Step 2–4:** run → FAIL, implement, run → PASS.
- [ ] **Step 5: Commit** `feat(synyp): class codes, labels and secret words`.

### Task 3: Store interface, memory store and the class service

**Files:** Create `src/synyp/store.ts`, `src/synyp/memory-store.ts`, `src/synyp/service.ts`, `tests/unit/synyp-service.test.ts`

**Interfaces:**
- Produces (`store.ts`):
  ```ts
  type ClassRow = { id: string; teacherId: string; code: string; name: string; studentCount: number; sessionVersion: number };
  type StudentRow = { id: string; classId: string; number: number; secretHash: string };
  interface Store {
    upsertTeacher(id: string, email: string): Promise<void>;
    insertClass(c: Omit<ClassRow, "id" | "sessionVersion">, students: { number: number; secretHash: string }[]): Promise<ClassRow>;
    classByCode(code: string): Promise<ClassRow | null>;
    classById(id: string): Promise<ClassRow | null>;
    classesOf(teacherId: string): Promise<ClassRow[]>;
    codeTaken(code: string): Promise<boolean>;
    studentsOf(classId: string): Promise<StudentRow[]>;
    studentById(id: string): Promise<StudentRow | null>;
    setSecretHash(studentId: string, hash: string): Promise<void>;
    bumpSessionVersion(classId: string): Promise<number>;
    addFailure(studentId: string, at: Date): Promise<void>;
    failuresSince(studentId: string, since: Date): Promise<number>;
    clearFailures(studentId: string): Promise<void>;
  }
  ```
  `createMemoryStore(seed?: MemorySeed): Store` (`MemorySeed = { classes: ClassRow[]; students: StudentRow[] }`).
- Produces (`service.ts`), all taking `store: Store` first:
  - `createClass(store, teacherId, name: string, count: number) → Promise<{ class: ClassRow; secrets: { number: number; secret: string }[] }>` — `count` 1–40 and `name` 1–10 chars, else throws `SynypError("bad-input")`
  - `classForLogin(store, code) → Promise<{ id: string; name: string; studentCount: number } | null>`
  - `studentLogin(store, code, number, secret, now = new Date()) → Promise<{ ok: true; studentId: string; classId: string; label: string; sessionVersion: number } | { ok: false; reason: "no-class" | "wrong" | "locked" }>`
  - `resetSecret(store, teacherId, studentId) → Promise<string>` (throws `SynypError("forbidden")` for another teacher's student)
  - `logoutAll(store, teacherId, classId) → Promise<void>`
  - `LOGIN_MESSAGES = { "no-class": "Мұндай сынып коды жоқ.", wrong: "Құпия сөз дұрыс емес.", locked: "Тым көп қате. 10 минуттан кейін қайталап көр." }`
- [ ] **Step 1: Tests** with the memory store: createClass returns `count` secrets, students numbered 1..count, hashes not equal to secrets; login with code in lowercase works and returns label `5Б-03`; wrong secret → `wrong`; 5 wrong then the correct one inside 10 min → `locked`; 5 wrong, then at +10 min 1 s the correct one → ok and failures cleared; number outside 1..count → `wrong` (not a different message, to avoid giving hints); resetSecret by another teacher → throws; logoutAll increments `sessionVersion`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Commit** `feat(synyp): class service with login lockout`.

### Task 4: Supabase store and live smoke check

**Files:** Create `src/synyp/supabase-store.ts`, `src/synyp/get-store.ts`, `scripts/db-check.ts`; Test `tests/unit/get-store.test.ts`

**Interfaces:**
- Produces: `createSupabaseStore(url: string, secretKey: string): Store` (one `createClient` with `{ auth: { persistSession: false } }`, snake_case ↔ camelCase mapping); `getStore(): Store | null` — `SYNYP_STORE=memory` → memory store seeded from `SYNYP_SEED` file path (JSON `MemorySeed`) — refuses (throws) when `NODE_ENV === "production"` and `VERCEL` is set; else Supabase store when `serverEnv()` is non-null; else `null`.
- [ ] **Step 1: Tests** for `getStore`: memory mode returns a store whose `classByCode` finds a seeded class; no env → `null`; memory mode with `VERCEL=1` and production → throws.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: `scripts/db-check.ts`:** with the live env, read `classes` count with the secret key (expects success) and read `classes` with the publishable key (expects an error or zero rows — proves RLS/grants block the public key). Prints `OK: secret key reads, public key blocked` or the failure. Kazakh + English messages.
- [ ] **Step 6: Commit** `feat(synyp): Supabase store and db:check`.

### Task 5: Student session, login API and the /kiru page

**Files:** Create `src/synyp/session.ts`, `src/app/api/kiru/route.ts` (POST login), `src/app/api/kiru/synyp/route.ts` (GET `?code=` → class name and count), `src/app/api/shygu/route.ts` (POST logout), `src/app/api/men/route.ts` (GET), `src/app/kiru/page.tsx`, `src/components/LoginForm.tsx`, `src/components/StudentBadge.tsx`, `src/components/WhoAreYou.tsx`; Modify `src/components/Header.tsx`, `src/app/layout.tsx`; Tests `tests/unit/session.test.ts`, `tests/unit/login-form.test.tsx`, `tests/e2e/kiru.spec.ts`, `tests/fixtures/synyp-seed.json`; Modify `playwright.config.ts` (webServer env `SYNYP_STORE=memory`, `SYNYP_SEED=tests/fixtures/synyp-seed.json`, `SESSION_SECRET=<64 hex test value>`)

**Interfaces:**
- Produces (`session.ts`): cookie name `es_student`; `signSession(p: { sid: string; cid: string; v: number; last: number }, secret: string): string`; `readSession(value: string | undefined, secret: string, now: number): SessionPayload | null` (null on bad signature or `now - last > 30 * 60_000`); `getStudent(store, cookies, now) → Promise<{ studentId; classId; label } | null>` (also null when the class `sessionVersion` ≠ `v`); every successful `/api/men` call re-issues the cookie with `last = now` (sliding idle window). Cookie: `httpOnly`, `sameSite: "lax"`, `secure` in production, `path: "/"`, `maxAge` 30 min.
- `/api/men` → `200 { label }` or `401`. When `getStore()` is null → `503 { message: NOT_CONNECTED }`.
- localStorage keys (child's device): `es_code`, `es_number`, `es_name`; sessionStorage `es_checked`.
- [ ] **Step 1: Tests** `session.test.ts`: round trip; tampered value → null; 30 min + 1 ms idle → null; 29 min → payload. Route test: `/api/men` with `getStore()` null → 503 with `NOT_CONNECTED`.
- [ ] **Step 2: Tests** `login-form.test.tsx` (mock `fetch`): step 1 «Сынып коды» → step 2 number buttons `1…N` labelled `5Б-01…` → step 3 «Құпия сөз» → on ok, asks «Атың кім?» (input, «Сақтау»), saves `es_name`; on `locked` shows the exact locked message; with `es_code`/`es_number` in localStorage it opens on step 3.
- [ ] **Step 3: E2E** `kiru.spec.ts` (seed: class `ALMA-5B`, name `5Б`, 3 students, student 2 secret `бота-47` hashed in the seed):
  - `student logs in`: type `alma-5b`, pick `5Б-02`, type `бота-47`, enter name `Айгерім С.` → header shows `Айгерім С. (5Б-02) · Шығу`.
  - `shared computer asks who you are`: after login, open a new page in the same context with sessionStorage cleared → dialog «Сен 5Б-02-сің бе?»; «Жоқ» → logged out and on `/kiru`, `es_name` removed.
  - `logout clears the name`: «Шығу» → header shows «Кіру» link, `es_name` gone.
- [ ] **Step 4:** FAIL → implement → PASS. The header (server component) renders `<StudentBadge />` (client) which calls `/api/men`; shows «Кіру» link to `/kiru` on 401, nothing on 503. `WhoAreYou` runs once per browser session (sessionStorage `es_checked`) when logged in; idle: a client timer calls `/api/shygu` after 30 min without pointer/key events and clears `es_name`.
- [ ] **Step 5:** `npm run build` still prerenders `/` and all `/ertegi/*` as static (check build output `○`/`●`).
- [ ] **Step 6: Commit** `feat(synyp): student login, session and header badge`.

### Task 6: Teacher auth (invite only) and admin page

**Files:** Create `src/lib/supabase/server.ts`, `src/proxy.ts`, `src/synyp/teacher.ts`, `src/app/mugalim/kiru/page.tsx`, `src/app/mugalim/qupiya-soz/page.tsx`, `src/app/auth/confirm/route.ts`, `src/app/admin/page.tsx`, `src/app/admin/actions.ts`; Tests `tests/unit/teacher.test.ts`

**Interfaces:**
- Produces: `getTeacher(): Promise<{ id: string; email: string } | null>` (uses `supabase.auth.getClaims()`; upserts the `teachers` row on first call); `isAdmin(email: string): boolean` (in `serverEnv().adminEmails`); `requireTeacher()` → redirects to `/mugalim/kiru`; admin server action `inviteTeacher(email)` → `auth.admin.inviteUserByEmail(email, { redirectTo: <site>/auth/confirm?next=/mugalim/qupiya-soz })`, only when the caller `isAdmin`; admin page lists teachers (e-mail, date) and has the invite form.
- Copy: sign-in page title «Мұғалімнің кіруі», fields «E-mail», «Құпия сөз», button «Кіру», error «E-mail немесе құпия сөз қате.»; set-password page «Жаңа құпия сөз ойлап табыңыз» (min 8 chars), button «Сақтау»; admin title «Әкімші», button «Шақыру», success «Шақыру жіберілді.»; non-admin → 404.
- [ ] **Step 1: Tests** `teacher.test.ts`: `isAdmin` case-insensitive; `inviteTeacher` from a non-admin throws and never calls the admin client (mock the Supabase client factory).
- [ ] **Step 2–4:** FAIL → implement following the fetched Supabase Next.js guide → PASS. With no env every page in this task shows `NOT_CONNECTED`.
- [ ] **Step 5: Manual check** (needs the live project, done by the controller with the user): invite your own e-mail from `/admin`, open the mail link, set a password, sign in at `/mugalim/kiru`.
- [ ] **Step 6: Commit** `feat(synyp): invite-only teacher sign-in and admin page`.

### Task 7: Teacher's local roster (names and secret words)

**Files:** Create `src/synyp/local-roster.ts`, `tests/unit/local-roster.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type Roster = { classId: string; className: string; code: string; names: Record<number, string>; secrets: Record<number, string>; savedAt: string; exportedAt?: string };
  loadRoster(classId: string): Promise<Roster | null>
  saveRoster(r: Roster): Promise<void>              // sets savedAt
  rosterToFile(r: Roster): { filename: string; json: string }   // filename `synyp-5B.json` (translitClassName), marks exportedAt
  rosterFromFile(json: string, expectedClassId?: string): Roster // zod-validated; wrong class → throws «Бұл файл басқа сыныпқа арналған.»
  needsBackup(r: Roster, now: Date): boolean       // true when never exported, or savedAt > exportedAt and exportedAt older than 7 days
  ```
  Storage: `idb-keyval`, key `roster:<classId>`.
- [ ] **Step 1: Tests** (use `fake-indexeddb` as a dev dependency): save/load round trip; file round trip; wrong class id throws the exact message; `needsBackup` cases.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Commit** `feat(synyp): teacher's local roster`.

### Task 8: Teacher page — classes, students, cards

**Files:** Create `src/app/mugalim/page.tsx`, `src/app/mugalim/actions.ts`, `src/app/mugalim/[classId]/page.tsx`, `src/app/mugalim/[classId]/kartochka/page.tsx`, `src/components/teacher/ClassForm.tsx`, `src/components/teacher/StudentTable.tsx`, `src/components/teacher/LoginCards.tsx`; Tests `tests/unit/student-table.test.tsx`, `tests/unit/mugalim-actions.test.ts`

**Interfaces:**
- Consumes: `requireTeacher`, `createClass`, `resetSecret`, `logoutAll`, `studentLabel`, roster functions.
- Server actions: `createClassAction(name, count) → { classId, code, secrets }`, `resetSecretAction(studentId) → { number, secret }`, `logoutAllAction(classId)`. Each checks `requireTeacher()` and ownership.
- `/mugalim`: «Менің сыныптарым» list (name, code, count) + «Жаңа сынып» form («Сынып аты», e.g. `5Б`; «Оқушылар саны» 1–40; button «Сынып ашу»). After creation the client saves `{secrets}` into the roster immediately, then shows the class page.
- `/mugalim/[classId]`: code shown large; table rows `5Б-01 | name input (placeholder «Аты, тегінің бірінші әрпі») | secret (from roster, or «—») | «Құпия сөзді жаңарту»`; buttons «Кіру карточкаларын басып шығару», «Тізімді файлға сақтау», «Тізімді файлдан жүктеу», «Барлық құрылғылардан шығару» (confirm dialog «Сыныптағы барлық оқушы сайттан шығады. Жалғастырамыз ба?»). Banner when `needsBackup`: «Тізімнің көшірмесін файлға сақтап қойыңыз: балалардың аты тек осы компьютерде.» When the roster is missing: «Бұл компьютерде оқушылардың аттары мен құпия сөздері жоқ. Тізімді файлдан жүктеңіз.» and the import button; names show empty, secrets «—».
- `/kartochka`: print layout (CSS `@media print`), 8 cards per A4, each: site address, class code, label `5Б-07`, name, secret word. Data from the roster only; without roster, the same missing-roster message.
- [ ] **Step 1: Tests** `student-table.test.tsx`: renders labels `5Б-01…`; typing a name calls `saveRoster` with it; `shows numbers and the import button when no local list`; reset shows the new secret and saves it. `mugalim-actions.test.ts`: actions refuse another teacher's class (memory store + mocked `requireTeacher`).
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Commit** `feat(synyp): teacher page, roster and login cards`.

### Task 9: Header links, docs and full verification

**Files:** Modify `src/components/Header.tsx` (nav: «Ертегілер», and «Мұғалімге» → `/mugalim` in the footer, not the main nav, so children are not distracted), `README.md`; Test: full suite

- [ ] **Step 1:** `npm test` → all pass; `npx tsc --noEmit` clean; `npm run e2e` → all pass; `npm run build` with no Supabase env → passes, tale routes static.
- [ ] **Step 2: Live check with the user** (controller): `npm run db:check` prints `OK`; invite → set password → sign in → create class `5Б` with 3 students → print cards → log in as `5Б-02` on another browser → «Барлық құрылғылардан шығару» logs that browser out on its next `/api/men` call.
- [ ] **Step 3: Commit** `docs(synyp): how to connect the class part`.
