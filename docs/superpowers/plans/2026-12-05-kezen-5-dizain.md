# Phase 5 — New design: 3D steppe, day/night, küy music — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the "AI-template" look with the approved design: a three.js steppe scene on the home page, a site-wide day/night theme, a site-wide küy player, and a Nomadic-Tribe-style visual language (paper grain, ink borders, hard offset shadows, Literata + Golos Text) on every page.

**Architecture:** Theme = `<html data-theme>` set before paint by an inline script, colours as CSS tokens overridden under `[data-theme=night]`. Music = one `MusicProvider` in the root layout owning a lazily created `AudioContext`. It plays `public/muzyka/kuy.mp3` (loaded on the first click) and falls back to the prototype's generated dombra while the file is loading or missing. The scene is a client-only module tree under `src/components/dala/`, ported from the prototype, loaded with `next/dynamic` on the home page only. Other pages change only through tokens and small class edits.

**Tech Stack:** existing Next.js 16.4, TypeScript, Tailwind 4, vitest 5, Playwright, axe. New dependency: `three` pinned to exactly `0.170.0` (the prototype's version), plus `@types/three` (dev, matching minor).

**Spec:** `docs/superpowers/specs/2026-12-04-kezen-5-dizain-design.md`. Approved prototype: `docs/superpowers/prototypes/2026-12-05-dala.html`, which is the source for every scene value, palette (`DAY`/`NIGHT`), shader, camera path and the `Music` class.

## Global Constraints

- All UI text Kazakh; «халық», never «ел». The four peoples always in `PEOPLES` order (kz, uz, tt, kg), equal size.
- Token names stay: `paper`, `paper-2`, `ink`, `muted`, `gold`, `focus`, `kz`, `uz`, `tt`, `kg`. New token `card`.
  - Day values: paper `#f1e9d8`, paper-2 `#e6dcc6`, card `#f8f2e4`, ink `#1d2340`, muted `#545a72`, gold `#b8892f`.
  - Night values: paper `#0d1430`, paper-2 `#16204a`, card `#121a36`, ink `#efe6d0`, muted `#b9b4c8`, gold `#f0c36a`.
  - People colours at night: kz `#5cc0c7`, uz `#8fa8e8`, tt `#8cc06e`, kg `#f08a7a`. Contrast must reach 4.5:1; adjust a value only if axe fails, and report it.
- Theme: `<html data-theme="day|night">`, localStorage key `ertegi-theme`, default `day` (ignore `prefers-color-scheme`), `<html suppressHydrationWarning>`, `@media print` always uses day colours.
- Shape: 2px ink borders; shadow `4px 4px 0 var(--color-ink)` with no blur; corners 2–6px. Only icon buttons and the intro disc are round. No gradients, no blurred soft shadows, no emoji icons, no `rounded-full` on text buttons.
- Fonts: Literata (headings, tale text) and Golos Text (UI) via `next/font/google` with `cyrillic-ext`. Lora and Nunito are removed.
- Music never starts by itself. It starts only from the header button or the intro's «Бастау». Header button: `aria-pressed`, labels «Музыканы қосу» / «Музыканы өшіру». Suspend when the tab is hidden. The file is fetched only after the first click.
- 3D only on `/` (never on reading or teacher pages). `<canvas aria-hidden="true">`. LCP element is the hero text, not the canvas. Scene height `78svh` on desktop, 60svh on phones.
- Weak device: narrow screen or ≤4 cores → 40 000 blades and pixel ratio 1; otherwise 140 000 and ≤1.5. Average under 24 fps for 3 s → shadows off, then fewer blades, then the static poster.
- Other pages' first-load JS may grow by at most 10 KB gzip. three.js must not appear in any other route's chunks.
- Whole existing unit + e2e suite stays green. No new external service. `.env` and keys never printed or committed.
- Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Stored theme is garbage or localStorage throws** (Safari private mode, `"dark"`, `null`): the page renders in day and the toggle still works. Pinned in Task 1.
2. **`kuy.mp3` missing, 404 or decode error:** the music button still works, using the generated dombra, with no unhandled rejection. Pinned in Task 2.
3. **No WebGL, or WebGL context lost mid-session:** the poster image is shown and the page stays usable. Pinned in Task 4 (e2e with WebGL disabled) and Task 4 unit (`webglcontextlost` → poster).
4. **Intro disc shown while the child-confirm modal («Сен 5Б-07-сің бе?») is open:** Esc goes to the modal only, and the catalogue is clickable under the disc. Pinned in Task 5 e2e.
5. **Night theme on the reading page:** words, underlines, `WordPopup` and `KnowCard` keep 4.5:1. Pinned in Task 6 (axe in both themes).

---

### Task 1: Theme tokens, fonts, paper grain, theme toggle

**Files:**
- Create: `src/lib/theme.ts`, `src/components/ThemeToggle.tsx`, `tests/unit/theme.test.ts`, `tests/unit/theme-toggle.test.tsx`, `tests/e2e/theme.spec.ts`
- Modify: `src/app/globals.css` (tokens, night block, grain, print, remove `bg-ornament-*` utilities and the body `ornament.svg`), `src/app/layout.tsx` (fonts, inline script, `suppressHydrationWarning`, `data-theme="day"` default), `src/components/Header.tsx` (add `ThemeToggle`)

**Interfaces:**
- Produces: `type Theme = "day" | "night"`, `THEME_KEY = "ertegi-theme"`, `parseTheme(v: unknown): Theme`, `THEME_INIT_SCRIPT: string`, `setTheme(t: Theme): void` (sets `document.documentElement.dataset.theme`, writes storage in try/catch, dispatches `window` event `"ertegi-theme"` with `detail: Theme`), and `useTheme(): [Theme, (t: Theme) => void]`. Tasks 2, 4 and 6 use `useTheme` and the event.

- [ ] **Step 1: Write the failing tests**
  - `theme.test.ts`: `parseTheme("night") === "night"`; `parseTheme("day") === "day"`; `parseTheme("dark")`, `parseTheme(null)` and `parseTheme(undefined)` give `"day"`.
  - Eval `THEME_INIT_SCRIPT` in a jsdom-like `document` stub with storage `"night"`: the result is `dataset.theme === "night"`. With a storage getter that throws: the result is `"day"` and no throw.
  - `theme-toggle.test.tsx`: renders a button with `aria-pressed="false"` and the label «Түнгі режимге ауыстыру». A click sets `document.documentElement.dataset.theme` to `"night"`, `aria-pressed="true"`, the label «Күндізгі режимге ауыстыру», and `localStorage["ertegi-theme"] === "night"`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/theme.test.ts tests/unit/theme-toggle.test.tsx`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `src/lib/theme.ts` and `ThemeToggle`, using the sun/moon icons from the prototype. The button is round, 44×44, with a 1.5px ink border.
- [ ] **Step 4: Tokens and fonts.**
  - Write the token values from Global Constraints into `@theme`. Add the `[data-theme=night]` overrides in `@layer base`, plus `--color-card` and `color-scheme: dark` for night.
  - Add the grain as a `body::after` fixed SVG feTurbulence layer, taken from the prototype `.grain`: day `multiply` .13, night `screen` .05, `pointer-events:none`.
  - Make `@media print` force day values.
  - Swap the fonts to Literata (400/600/800, italic 400) and Golos Text (400/500/600). Keep the variable names `--font-tale` and `--font-ui` so components don't change.
  - Insert `THEME_INIT_SCRIPT` in `<head>` with `dangerouslySetInnerHTML`.
- [ ] **Step 5: Write the e2e test** `theme.spec.ts`:
  - with `addInitScript` setting `localStorage["ertegi-theme"]="night"`, `/` has `html[data-theme=night]` at `domcontentloaded`;
  - clicking the toggle on `/` and navigating to `/alem` keeps night;
  - `page.emulateMedia({ media: "print" })` gives a day `--color-paper`.
- [ ] **Step 6: Run** `npm test && npx playwright test tests/e2e/theme.spec.ts`. Expected: PASS, and the old suite stays green.
- [ ] **Step 7: Commit** `feat(theme): day/night tokens, Literata + Golos, paper grain, theme toggle`.

### Task 2: Music — küy file player with generated fallback

**Files:**
- Create: `public/muzyka/kuy.mp3` (move `музыка.mpeg` from the repo root: `git mv` is not possible since it is untracked, so plain `mv`), `src/lib/music/generated.ts` (port of the prototype `Music` class), `src/lib/music/engine.ts`, `src/components/MusicProvider.tsx`, `src/components/MusicToggle.tsx`, `tests/unit/music-engine.test.ts`, `tests/unit/music-toggle.test.tsx`
- Modify: `src/app/layout.tsx` (wrap the body content in `MusicProvider`), `src/components/Header.tsx` (add `MusicToggle` after `ThemeToggle`)

**Interfaces:**
- Consumes: `Theme`, `"ertegi-theme"` event (Task 1).
- Produces: `class MusicEngine { constructor(opts: { ctxFactory?: () => AudioContext; fetchFile?: (url: string) => Promise<ArrayBuffer>; url?: string }); setOn(on: boolean): Promise<void>; setNight(n: boolean): void; suspend(): void; resume(): void; readonly source: "none" | "generated" | "file" }`. Default url `/muzyka/kuy.mp3`. Also `useMusic(): { on: boolean; toggle(): void; start(): void }`; Task 5's «Бастау» calls `start()`.

- [ ] **Step 1: Write the failing tests** (fake `AudioContext` with spies; fake `fetchFile`):
  - Constructing does not call `ctxFactory` or `fetchFile`.
  - The first `setOn(true)` creates the context once and calls `fetchFile("/muzyka/kuy.mp3")` once. A second toggle doesn't fetch again.
  - While the fetch is pending, `source === "generated"`. After it resolves and decodes, `source === "file"`, the buffer source has `loop === true`, and the generated layer's gain targets 0.
  - `fetchFile` rejects (Review Focus 2): `source` stays `"generated"`, no unhandled rejection (`process.on("unhandledRejection")` spy not called), and `setOn(false)` then `setOn(true)` still works.
  - `setNight(true)` in file mode sets the lowpass frequency target below 2000 Hz and raises the reverb send. `setNight(false)` restores them.
  - `music-toggle.test.tsx`: the toggle starts `aria-pressed="false"` with «Музыканы қосу». A click gives `aria-pressed="true"` and «Музыканы өшіру». Nothing plays on mount.
- [ ] **Step 2: Run** `npx vitest run tests/unit/music-engine.test.ts tests/unit/music-toggle.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement the engine.**
  - Graph: buffer source → lowpass → split to dry and convolver (reuse `impulse()` from the prototype) → master. Fade in over 2 s. Loop point = whole buffer.
  - The generated class keeps the prototype's wind, birds (day) and crickets (night) as a quiet bed under the file, at gain 0.35. The plucks and drone play only while `source !== "file"`.
  - The provider listens for `visibilitychange` (suspend/resume) and for the `"ertegi-theme"` event (`setNight`).
  - The toggle uses the prototype's 4-bar equaliser icon, animated only while playing and only when `prefers-reduced-motion: no-preference`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Manual check.** Run `npm run dev`, click the music button and use DevTools Network to confirm `kuy.mp3` loads only after the click. Tell the user to listen, since the implementer cannot hear it.
- [ ] **Step 6: Commit** `feat(music): site-wide küy player with generated fallback`.

### Task 3: Shared visual language across components

**Files:**
- Create: `src/components/OrnamentRule.tsx`, `tests/unit/style-guard.test.ts`, `tests/unit/ornament-rule.test.tsx`
- Modify: every file listed by `grep -rln "bg-white" src` (15 files) and by `grep -rlnE "#[0-9a-fA-F]{6}" src --include=*.tsx` (16 files); `src/components/TaleCover.tsx`, `src/components/Catalog.tsx`, `src/components/PeopleFilter.tsx`, `src/components/Footer.tsx`, `src/components/Header.tsx` (logo as an ink-bordered paper label; nav links lose `rounded-full`)

**Interfaces:**
- Produces: `OrnamentRule({ className?: string })`. It renders `<div role="presentation" aria-hidden="true">` with an inline SVG of the ram's-horn motif from the prototype's `motif()`, repeated, using `currentColor`.

- [ ] **Step 1: Write the failing tests.**
  - `style-guard.test.ts` reads every `src/**/*.tsx` and `globals.css` and expects zero matches for `bg-white`, `bg-ornament-`, `ornament.svg`, `linear-gradient(`, `radial-gradient(` and `rounded-full` on elements that contain text. In practice: allow `rounded-full` only in files on an explicit list (`ThemeToggle.tsx`, `MusicToggle.tsx`, `PeopleSymbol.tsx`, plus any file that renders a dot or avatar, each named in the test with a one-line reason).
  - The same test checks that hex colours in `.tsx` appear only in an allow-list: SVG artwork in `PeopleSymbol.tsx`, the header logo, and three.js palettes under `src/components/dala/`.
  - `ornament-rule.test.tsx`: renders `aria-hidden="true"` and contains an `svg`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/style-guard.test.ts`. Expected: FAIL, listing the offending files.
- [ ] **Step 3: Restyle.**
  - `bg-white` → `bg-card`. Cards and buttons get `border-2 border-ink rounded-[4px] shadow-[4px_4px_0_var(--color-ink)]`; on press, `active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)]`.
  - `TaleCover`: drop the dark overlay gradient. The cover image sits inside an ink frame; the title (Literata) and translation (muted) go under the image. The first catalogue card may be wider; cards must not all look identical (spec §11).
  - Each hard-coded hex becomes a token or a `color-mix()` of tokens.
  - Delete `public/ornament.svg` if nothing references it.
- [ ] **Step 4: Run** `npm test && npm run e2e`. Expected: PASS. Fix any selector that relied on removed classes without changing behaviour.
- [ ] **Step 5: Commit** `feat(style): ink borders, offset shadows, no gradients, OrnamentRule`.

### Task 4: 3D steppe scene module

**Files:**
- Create under `src/components/dala/`:
  - `quality.ts`, `palette.ts`
  - `scene.ts`: renderer, composer, post passes and the frame loop
  - `terrain.ts`, `yurt.ts`, `grass.ts`, `tulips.ts`, `river.ts`, `mountains.ts`, `sky.ts` (sky, stars, moon, clouds, eagle), `life.ts` (fireflies, smoke, shanyrak glow)
  - `DalaCanvas.tsx`
- Create tests: `tests/unit/dala-quality.test.ts`, `tests/unit/dala-palette.test.ts`, `tests/unit/dala-canvas.test.tsx`
- Modify: `package.json` (`"three": "0.170.0"`, dev `"@types/three": "~0.170.0"`)

**Interfaces:**
- Consumes: `Theme` and the `"ertegi-theme"` event (Task 1).
- Produces:
  - `pickQuality(env: { width: number; height: number; cores: number }): { blades: 40000 | 140000; pixelRatioMax: 1 | 1.5; msaa: 0 | 4 }`.
  - `class FpsGovernor { constructor(onStep: (level: 1 | 2 | 3) => void); tick(dtSeconds: number): void }`. It steps once each time the average stays below 24 fps over a 3 s window: 1 = shadows off, 2 = blades halved, 3 = poster.
  - `lerpPalette(k: number): Palette`, where `Palette` holds every key of the prototype's `DAY`/`NIGHT`.
  - `createScene(canvas: HTMLCanvasElement, opts: { quality: Quality; reducedMotion: boolean; night: boolean; skipIntro: boolean }): { setNight(n: boolean): void; playIntro(): void; pause(): void; resume(): void; dispose(): void }`.
  - `DalaCanvas({ skipIntro: boolean; onFallback(): void })`.

- [ ] **Step 1: Write the failing tests.**
  - `pickQuality({width:375,height:812,cores:8}).blades === 40000`; `pickQuality({width:1440,height:900,cores:4}).blades === 40000`; `pickQuality({width:1440,height:900,cores:8})` gives `{blades:140000, pixelRatioMax:1.5, msaa:4}`.
  - `FpsGovernor`: 3 s of `tick(1/20)` calls → `onStep(1)` once; another 3 s → `onStep(2)`; another → `onStep(3)`; 3 s at 60 fps → no step.
  - `lerpPalette(0).fog` equals the day `#cddfe8`; `lerpPalette(1).fog` equals the night `#0f1a3c`; `lerpPalette(0.5)` lies between them on every channel.
  - `dala-canvas.test.tsx`: with `HTMLCanvasElement.prototype.getContext` returning `null`, `onFallback` is called once. Dispatching `webglcontextlost` on the canvas after mount also calls `onFallback`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/dala-*.test.*`. Expected: FAIL.
- [ ] **Step 3: Port the prototype module by module**, with the same values, shaders and camera path (`CAM_FROM (-5,2.6,17)`, `LOOK_FROM (-2,9,0)`, `CAM_TO`/`LOOK_TO` and the narrow variants).
  - Import post passes from `three/examples/jsm/...`.
  - Keep `#include <tonemapping_fragment>` and `#include <colorspace_fragment>` on their own lines in every custom shader.
- [ ] **Step 4: Wire the lifecycle.**
  - Pause on `visibilitychange` and when the canvas leaves the viewport (`IntersectionObserver`).
  - With `reducedMotion`, render one frame per theme change.
  - `dispose()` frees geometries, materials, textures and render targets, and removes listeners.
- [ ] **Step 5: Run** `npm test`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(dala): three.js steppe scene ported from approved prototype`.

### Task 5: Home hero, intro disc, posters

**Files:**
- Create: `src/components/DalaHero.tsx`, `src/components/IntroDisc.tsx`, `scripts/dala-posters.ts` (Playwright: opens `/?poster=day|night`, waits for the `data-dala-ready` attribute, screenshots the canvas to `public/dala/kunduz.jpg` / `tun.jpg`, 1600 px wide, JPEG q80, ≤ 250 KB each), `tests/unit/intro-disc.test.tsx`, `tests/e2e/home.spec.ts`
- Modify: `src/app/page.tsx` (replace `Hero` with `DalaHero`), `package.json` (script `"dala:posters": "tsx scripts/dala-posters.ts"`)
- Delete: `src/components/Hero.tsx`

**Interfaces:**
- Consumes: `DalaCanvas` (Task 4), `useMusic().start` (Task 2), `useTheme` (Task 1).
- Produces: `INTRO_KEY = "ertegi-intro"` in `sessionStorage`.

- [ ] **Step 1: Write the failing tests.**
  - `intro-disc.test.tsx`:
    - with empty sessionStorage the disc shows «ЕРТЕГІ САНДЫҒЫ», «Бастау» and «Дыбыссыз бастау»;
    - «Бастау» calls `start()` once and sets `sessionStorage["ertegi-intro"]`;
    - «Дыбыссыз бастау» doesn't call `start()`;
    - with the key already set, nothing renders;
    - the disc has no `role="dialog"` and no keydown listener for Escape.
  - `home.spec.ts`:
    - the h1 «Төрт халық — бір ертегі әлемі» is visible at load;
    - while the disc is shown, a catalogue cover link is clickable and navigates;
    - reloading in the same context shows no disc;
    - with `--disable-webgl` (separate test project or `launchOptions`), `img[src*="/dala/kunduz.jpg"]` is visible (Review Focus 3);
    - with the child-confirm modal open, pressing Escape closes the modal and the disc remains (Review Focus 4; reuse the fixture flow from `tests/e2e/synyp.spec.ts` that opens «Сен 5Б-07-сің бе?»).
- [ ] **Step 2: Run** `npx vitest run tests/unit/intro-disc.test.tsx && npx playwright test tests/e2e/home.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `DalaHero`.**
  - Layout: `section` `relative h-[60svh] md:h-[78svh]`. Inside it: the poster `<img>` (day or night by theme, `fetchpriority` high only on the active one), then `DalaCanvas` via `next/dynamic({ ssr: false })` fading in over the poster, then the hero text from the prototype.
  - Hero text: kicker «Қазақ · Өзбек · Татар · Қырғыз», h1 with italic «бір», the sentence «Киіз үйге кір, ертегі оқы, сөздерін салыстыр, жасырын құпияларды тап.», and a CTA «Ертегілерді оқу →» to `#ertegiler`, placed with no box and with a theme-dependent `text-shadow`.
  - The text is hidden while the disc shows (spec §5).
  - The header stays a normal band above the scene.
- [ ] **Step 4: Generate the posters.** Run `npm run dev` in one terminal and `npm run dala:posters` in another. Check both files exist and are ≤ 250 KB.
- [ ] **Step 5: Run** `npm test && npm run e2e`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(home): 3D steppe hero, one-time intro disc, poster fallback`.

### Task 6: Other pages, accessibility in both themes, bundle check

**Files:**
- Modify: `src/components/TaleText.tsx` and `.tale-word` styles in `globals.css` (underline colours via tokens), `src/components/KnowCard.tsx`, `src/components/WordPopup.tsx`, `src/components/game/*` (buttons, chest, test), `src/components/alem/AlemMap.tsx` (night: `filter: brightness(.82)` on the picture, frame uses tokens), teacher pages (tokens and fonts only), `tests/e2e/a11y.spec.ts`
- Create: `scripts/route-js-size.ts` (parses the `.next` build manifest and prints first-load gzip KB per route as JSON)

- [ ] **Step 1: Extend the failing test.**
  - In `a11y.spec.ts`, loop over `["day","night"]`, set `localStorage["ertegi-theme"]` via `addInitScript`, and run the axe check on the existing `PAGES` (Review Focus 5).
  - Add `/` to the 375 px no-horizontal-scroll list.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/a11y.spec.ts`. Expected: FAIL on the night pages.
- [ ] **Step 3: Fix contrast.** Fix it per usage first. Change a token value only if that is the only fix, and note every changed value in the commit body.
- [ ] **Step 4: Bundle check.**
  - Get the baseline from the plan's BASE commit, in a separate worktree: `npm run build && npx tsx scripts/route-js-size.ts > before.json`. Use the script from this task, copied in.
  - Now build this branch the same way and save `after.json`.
  - Expected: every route except `/` grows ≤ 10 KB, and `grep -l "three" .next/static/chunks/app/**` lists only home-route chunks.
- [ ] **Step 5: Run** the full `npm test && npm run e2e`. Expected: all green.
- [ ] **Step 6: Commit** `feat(style): night theme across reading, games, map and teacher pages; a11y both themes`.

---

**After all tasks (not code):** the user listens to the küy in both themes, and the project team checks the home page once on a real school computer against the spec's weak-laptop criteria (spec §6).
