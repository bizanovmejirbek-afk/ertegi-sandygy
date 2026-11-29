# Phase 3 — Fox Helper (AI mascot) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A logged-in child on a tale page can ask the fox helper a few fixed questions (no free text) and get a short, kind Kazakh answer from Claude Haiku, within strict daily limits so the team's API budget cannot run out.

**Architecture:** One server route `/api/komekshi` builds the prompt **itself** from the tale JSON and glossary (the client sends only a button kind, a slug and a word position — never text), checks the limits, reserves a usage row, calls Claude, records the tokens and returns the answer. Answers are never stored; only call counts and tokens are. If `ANTHROPIC_API_KEY` is not set, the fox is simply not shown — so the live site cannot spend anything until the team adds the key to Vercel.

**Tech Stack:** existing Next.js 16.4 / TypeScript / Tailwind 4 / zod 4 / vitest 5 / Playwright; `@anthropic-ai/sdk` 1.14 (move from devDependencies to dependencies — Vercel needs it at runtime); Store interface (memory + Supabase).

**Spec:** `docs/superpowers/specs/2026-11-28-ertegi-sandygy-design.md` §4.5 (fox, buttons), §8.2 (route, model, prompt, limits, no storage), §6 (admin sees AI cost). Builds on phases 2a/2b (student session, pre-test gate, teacher/admin pages).

## Global Constraints

- All UI text Kazakh; copy strings here are exact.
- Model `claude-haiku-5-5`, non-streaming `messages.create`, `max_tokens: 600`, `thinking: { type: "disabled" }`, `output_config: { effort: "low" }` (verify these parameter names against the installed SDK types and the claude-api skill before coding; drop `effort` if the SDK rejects it with thinking disabled).
- System prompt (exact, spec §8.2): «10 жасар балаға жай, мейірімді қазақ тілімен, 3–5 сөйлеммен жауап бер. Тек осы ертегі мен осы сөздер туралы айт. Білмесең, „мұғаліміңнен сұра“ де. Сөздікте бар аударманы өзгертпе.»
- No child name, label, number or class code is ever sent to Claude. Requests carry only tale text and glossary data.
- Buttons only, no free-text field: «Ертегіні қысқаша айтып берші», «Бұл сөйлемді түсіндірші», «Бұл сөз басқа тілдерде қалай?», «Бұл мақал/тіркес не дейді?» (the last only for a phrase/proverb unit).
- **Limits (team decision):** at most **5 questions per child per day** (teacher may only lower it, 0–5); class default **150 per day** (teacher may only lower it, 0–150); site-wide daily limit and monthly budget set by the admin (defaults **500 calls/day**, **5 USD/month**). Any limit reached → «Түлкі демалып жатыр, ертең кел.» A failed Claude call does not use up the child's question.
- Logged-out readers and children whose pre-test is due see no fox.
- Answers are not stored. `ai_calls` keeps: student, class, day, input/output tokens, ok flag, time.
- Cost estimate uses Haiku 5.5 prices: 0.10 USD / 1M input, 0.50 USD / 1M output tokens.
- Tale pages stay static (`/ertegi/*` ●); the fox is a client component.
- Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Prompt injection through the client:** a crafted request with extra text or a far-away paragraph index must not reach Claude — the server rebuilds all text from the tale JSON and rejects out-of-range positions. Pinned in Task 2.
2. **Budget can't be exceeded by parallel clicks:** five quick double-clicks from one child give at most 5 Claude calls that day. Pinned in Task 3 (`parallel asks respect the limit`).
3. **No API key on the live site:** the fox is hidden and `/api/komekshi` answers 503 without calling anything. Pinned in Task 4.
4. **Claude error or refusal:** the child sees «Түлкі қазір жауап бере алмады. Кейінірек қайталап көр.» and keeps the question. Pinned in Task 3.
5. **Long tale (Аяз би, ~27k chars) summary:** the request stays under a fixed input cap (truncate the tale to 24 000 characters for the summary) so one click can't cost much. Pinned in Task 2.

---

### Task 1: Tables, settings and store methods

**Files:** Create `supabase/migrations/20261130000000_tulki.sql`; Modify `src/synyp/store.ts`, `memory-store.ts`, `supabase-store.ts`, `package.json` (move `@anthropic-ai/sdk` to dependencies), README migrations list; Test `tests/unit/memory-store-ai.test.ts`.

**Interfaces:**
- SQL: `ai_calls(id bigint identity pk, student_id uuid references students on delete cascade, class_id uuid references classes on delete cascade, day date not null, ok boolean not null default false, input_tokens int not null default 0, output_tokens int not null default 0, at timestamptz default now())` + indexes `(student_id, day)`, `(class_id, day)`, `(day)`; `ai_settings(id int primary key default 1 check (id = 1), site_daily_limit int not null default 500, monthly_budget_usd numeric(8,2) not null default 5)` with one inserted row; `alter table classes add column ai_student_limit int not null default 5 check (ai_student_limit between 0 and 5), add column ai_class_limit int not null default 150 check (ai_class_limit between 0 and 150)`; RLS on, revoke anon/authenticated, grants to service_role (+ sequences).
- Store: `reserveAiCall(sid, classId, day: string) → Promise<number /*id*/>`, `finishAiCall(id, ok, inputTokens, outputTokens) → Promise<void>`, `aiCallsCount({ studentId?, classId?, day }) → Promise<number>` (counts reserved + ok rows; failed rows with `ok=false` and tokens 0 that were finished as failed do **not** count — implement by deleting the row on failure in `finishAiCall(id, false, …)` when tokens are 0), `aiMonthTokens(monthStart: string) → Promise<{input: number; output: number; calls: number}>` (paged), `aiSettings() / setAiSettings(…)`, `setClassAiLimits(classId, student, cls)`; `ClassRow` gains `aiStudentLimit`, `aiClassLimit`.
- [ ] Tests (memory): reserve+count; failed call with 0 tokens doesn't count; month totals sum only that month; settings round trip; limits clamp via check (memory store rejects out-of-range with an Error).
- [ ] FAIL → implement → PASS; commit `feat(tulki): AI usage tables and store`.

### Task 2: Prompt builder (pure)

**Files:** Create `src/synyp/tulki-prompt.ts`; Test `tests/unit/tulki-prompt.test.ts`.

**Interfaces:**
- `type AskKind = "summary" | "sentence" | "word" | "phrase"`.
- `buildAsk(tale: Tale, glossary: Glossary, kind: AskKind, pos?: { para: number; token: number }) → { system: string; user: string } | null` — null for invalid input (missing/out-of-range pos for sentence/word/phrase; `phrase` when the token is not inside a unit of kind phrase/proverb).
  - summary: tale title + full text (paragraphs joined) truncated to 24 000 chars + «Ертегіні 3–5 сөйлеммен қысқаша айтып бер.»
  - sentence: the sentence containing the token (split the paragraph on `.!?…` keeping quotes), plus the previous and next sentence as context + the paragraph's verified Kazakh translation if present + «Осы сөйлемді түсіндір.»
  - word: the surface word, its glossary entry (kk, uz, tt, kg, meaningKk) and its sentence + «Бұл сөз басқа тілдерде қалай екенін және мағынасын түсіндір.»
  - phrase: the unit's surface text, glossary entry (incl. proverbKk) and sentence + «Бұл мақал/тіркес не дейді?»
- [ ] Tests: each kind's user text contains the expected pieces and never anything from another paragraph than ±1 sentence; out-of-range → null; summary of a 30 000-char tale ≤ 24 000 chars of tale text; system prompt equals the exact constraint string.
- [ ] FAIL → implement → PASS; commit `feat(tulki): prompt builder`.

### Task 3: Ask service with limits

**Files:** Create `src/synyp/tulki.ts` (server-only), `src/synyp/tulki-llm.ts` (server-only Anthropic client wrapper); Test `tests/unit/tulki.test.ts`.

**Interfaces:**
- `type FoxLlm = (p: { system: string; user: string }) => Promise<{ text: string; inputTokens: number; outputTokens: number }>`; `anthropicFox(apiKey): FoxLlm` (throws on refusal/empty).
- `askFox(store, deps: { llm: FoxLlm; facts/tale+glossary loaders; now: Date }, student: {studentId, classId}, req: {slug, kind, pos?}) → Promise<{ ok: true; text: string; left: number } | { ok: false; reason: "limit" | "bad" | "failed" }>`:
  1. `buildAsk` → null ⇒ `bad`.
  2. limits for `day = now` (Asia/Almaty date, `YYYY-MM-DD`): child count < class `aiStudentLimit`, class count < `aiClassLimit`, site count < `site_daily_limit`, month cost (from `aiMonthTokens`) < `monthly_budget_usd` ⇒ else `limit`.
  3. `reserveAiCall` **before** calling (so parallel clicks are counted), re-check the child's count after reserving; over ⇒ delete reservation, `limit`.
  4. call `llm`; on error ⇒ `finishAiCall(id, false, 0, 0)` (row deleted) ⇒ `failed`; on success ⇒ `finishAiCall(id, true, in, out)`.
  5. `left` = child limit − child count.
- Messages: `TULKI_MESSAGES = { limit: "Түлкі демалып жатыр, ертең кел.", failed: "Түлкі қазір жауап бере алмады. Кейінірек қайталап көр.", bad: "Бір нәрсе дұрыс болмады. Қайталап көр." }`.
- [ ] Tests with the memory store and a fake llm: 6th ask same day ⇒ limit; next day allowed; `parallel asks respect the limit` (Promise.all of 8 asks with limit 5 ⇒ exactly 5 llm calls); llm throws ⇒ failed and the child still has 5 left; class limit and site limit and monthly budget each block; teacher limit 0 ⇒ limit.
- [ ] FAIL → implement → PASS; commit `feat(tulki): ask service with limits`.

### Task 4: Route

**Files:** Create `src/app/api/komekshi/route.ts` (GET status, POST ask), handlers in `src/synyp/tulki-handlers.ts`; Test `tests/unit/tulki-route.test.ts`.

**Interfaces:**
- `GET /api/komekshi` → `{ enabled: boolean, left: number }` (enabled = key set, store connected, child logged in, pre-test not due, child limit > 0); 401/503 like other routes.
- `POST /api/komekshi { slug, kind, para?, token? }` → `200 { text, left }` | `429 { message: limit }` | `502 { message: failed }` | `400 { message: bad }` | `409` pre-test due (reuse the 2b gate) | `503` when `ANTHROPIC_API_KEY` missing (no Claude call). Same-origin + JSON + zod guards; `Cache-Control: no-store`; force-dynamic. Also per-IP limiter key `tulki:<ip>` 60 / 10 min.
- In e2e/memory mode `TULKI_FAKE=1` uses a fake llm returning «Бұл — сынақ жауабы.» (refused in production like SYNYP_STORE=memory).
- [ ] Tests: no key → 503 and fake llm never called; happy path; limit 429; pre-test due 409; bad pos 400.
- [ ] FAIL → implement → PASS; commit `feat(tulki): /api/komekshi`.

### Task 5: Fox UI

**Files:** Create `src/components/game/Tulki.tsx` (corner button + panel), `src/components/game/TulkiAsk.tsx` (shared ask hook); Modify `WordPopup.tsx` (two buttons), `src/app/ertegi/[slug]/page.tsx`; Tests `tests/unit/tulki-ui.test.tsx`, `tests/e2e/tulki.spec.ts`.

**Copy / behaviour:**
- Corner button (bottom-right, 56px circle, simple SVG fox, `aria-label` «Түлкі-көмекші»), only when `GET /api/komekshi` says enabled. Panel title «Түлкі-көмекші», line «Бүгін тағы {left} сұрақ қоя аласың.», button «Ертегіні қысқаша айтып берші», hint «Сөзді басып, „🦊 Түлкіден сұра“ батырмасын қолдан.»
- Word popup (logged in + enabled): «🦊 Бұл сөз басқа тілдерде қалай?», «🦊 Бұл сөйлемді түсіндірші», and for phrase/proverb units «🦊 Бұл мақал/тіркес не дейді?». Each opens the panel with the answer.
- Answer bubble: plain text (no markdown rendering), `aria-live="polite"`, loading text «Түлкі ойланып жатыр…»; buttons disabled while loading; on 429 shows the limit message and disables asking; `left` updates.
- [ ] Tests: hidden when disabled/logged out; summary ask posts `{slug, kind:"summary"}` only (no text); word ask posts para/token; limit message; e2e with TULKI_FAKE=1: ask summary → sees «Бұл — сынақ жауабы.» and «Бүгін тағы 4 сұрақ…».
- [ ] FAIL → implement → PASS; build still `/ertegi/*` ●; commit `feat(tulki): fox helper UI`.

### Task 6: Teacher and admin controls

**Files:** Modify teacher class page (+ action `setAiLimitsAction(classId, perStudent, perClass)` with ownership), `src/app/admin/page.tsx` + actions; Tests.

- Teacher: «Түлкі-көмекші» section: «Бір оқушыға күніне: [0–5]», «Сыныпқа күніне: [0–150]», «Сақтау»; values clamp; texts «Тек азайтуға болады.»
- Admin: «Түлкі-көмекші шығыны»: today's calls, this month's calls, input/output tokens, estimated cost «≈ {x} $» (Haiku prices), form «Күнделікті шек (бүкіл сайт)», «Айлық бюджет, $», «Сақтау» (admin-only server action).
- [ ] Tests: ownership/admin refusals, clamping, cost math (1M input + 1M output = 0.60 $).
- [ ] FAIL → implement → PASS; commit `feat(tulki): teacher and admin limits`.

### Task 7: Docs and verification

- [ ] README «Түлкі-көмекші»: run migration `20261130000000_tulki.sql`; the fox works only after adding `ANTHROPIC_API_KEY` in Vercel (Sensitive) and redeploying; limits and where to change them; cost estimate (≈ 0.001–0.003 $ per question).
- [ ] `npx vitest run`, `npx tsc --noEmit`, `npm run build` (no Supabase env, `/ertegi/*` ●), `npm run e2e`.
- [ ] Live check with the user (controller): run the migration; locally with the real key ask 1–2 questions on the test class; check admin cost; only then decide whether to add the key to Vercel.
- [ ] Commit `docs(tulki): setup`.
