import "server-only";
import type { NextResponse } from "next/server";
import { z } from "zod";
import type { Glossary, GlossaryEntry } from "@/content/schema";
import { studentLabel } from "./codes";
import { FINISH_MESSAGE, type FactsSource, type Game } from "./game";
import { forbidden, json, notConnected, requireStudent } from "./handlers";
import { sameOrigin } from "./origin";
import type { SessionStudent } from "./session";
import type { Store } from "./store";
import { testDue } from "./test-due";

// Route logic for the game API. Every handler takes the server clock `now` (never a time from the
// client); route files only wire the real store, clock and dependencies.

export const LOGIN_FIRST = "Ұпай жинау үшін сыныпқа кір.";
export const OPEN_FIRST = "Алдымен ертегіні аш.";
/** While the pre-test is due (spec §7: required on the first login) the game is closed. */
export const TEST_FIRST = "Алдымен тестті тапсыр.";

export type GameDeps = {
  game: Game;
  secret: string | null;
  glossaryEntry(lemmaId: string): Promise<GlossaryEntry | null>;
  /** The whole glossary: wrong options for the word game when the chest is too small. */
  glossaryAll(): Promise<Glossary>;
  /** Tale facts (secret targets) for «Құпия кітабым». */
  facts: FactsSource;
  /** slug → title of every tale. */
  taleTitles(): Promise<Record<string, string>>;
  /** The test version a pre-test result must have before the game opens. */
  testVersion: string;
};

export const badRequest = () => json({ message: "bad-request" }, 400);

const Slug = z.string().regex(/^[a-z0-9-]+$/).max(80);
const ItemId = z.string().min(1).max(80);
const LemmaId = z.string().min(1).max(120);

const SlugBody = z.object({ slug: Slug });
const TabuBody = z.object({ slug: Slug, kind: z.enum(["hidden", "secret"]), id: ItemId });
const TapsyrmaBody = z.object({ slug: Slug, id: ItemId, choice: z.number().int().min(0).max(20) });
const AddBody = z.object({ lemmaId: LemmaId });
const JauapBody = z.object({ lemmaId: LemmaId, choice: z.string().max(200) });

type Ctx = { student: SessionStudent };
type Guarded = { ok: true; student: SessionStudent } | { ok: false; res: NextResponse };
/** What the guards need: only the session secret (the test routes share them). */
type GuardDeps = { secret: string | null };

export async function guardGet(store: Store | null, req: Request, now: Date, deps: GuardDeps): Promise<Guarded> {
  if (!store || !deps.secret) return { ok: false, res: notConnected() };
  const student = await requireStudent(store, deps.secret, req, now.getTime());
  if (!student) return { ok: false, res: json({ message: LOGIN_FIRST }, 401) };
  return { ok: true, student };
}

/** Same-origin, JSON content type, zod body, then the student session. */
export async function guardPost<T>(
  store: Store | null,
  req: Request,
  now: Date,
  deps: GuardDeps,
  schema: z.ZodType<T>,
): Promise<({ ok: true; body: T } & Ctx) | { ok: false; res: NextResponse }> {
  if (!store || !deps.secret) return { ok: false, res: notConnected() };
  if (!sameOrigin(req)) return { ok: false, res: forbidden() };
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return { ok: false, res: badRequest() };
  }
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { ok: false, res: badRequest() };
  }
  const body = schema.safeParse(raw);
  if (!body.success) return { ok: false, res: badRequest() };
  const student = await requireStudent(store, deps.secret, req, now.getTime());
  if (!student) return { ok: false, res: json({ message: LOGIN_FIRST }, 401) };
  return { ok: true, body: body.data, student };
}

/** guardPost, then the game's lock: 409 «Алдымен тестті тапсыр.» while the pre-test is due. */
async function guardGame<T>(
  store: Store | null,
  req: Request,
  now: Date,
  deps: GameDeps,
  schema: z.ZodType<T>,
): Promise<({ ok: true; body: T } & Ctx) | { ok: false; res: NextResponse }> {
  const g = await guardPost(store, req, now, deps, schema);
  if (!g.ok) return g;
  const { studentId, classId } = g.student;
  if ((await testDue(store!, studentId, classId, deps.testVersion)) === "pre") {
    return { ok: false, res: json({ message: TEST_FIRST }, 409) };
  }
  return g;
}

const progressRow = async (store: Store, sid: string, slug: string) =>
  (await store.progressOf(sid)).find((p) => p.taleSlug === slug);
const started = async (store: Store, sid: string, slug: string) => (await progressRow(store, sid, slug))?.startedAt != null;

/** A glossary entry the team verified: unverified AI text never enters the chest or its game. */
const verifiedEntry = async (deps: GameDeps, lemmaId: string) => {
  const e = await deps.glossaryEntry(lemmaId);
  return e?.verified ? e : null;
};

/** GET /api/oqu?slug= → this tale's game state for the reader page, plus the whole chest. */
export async function oquHandler(store: Store | null, req: Request, now: Date, deps: GameDeps) {
  const g = await guardGet(store, req, now, deps);
  if (!g.ok) return g.res;
  const slug = Slug.safeParse(new URL(req.url).searchParams.get("slug"));
  if (!slug.success) return badRequest();
  const sid = g.student.studentId;
  const [progress, finds, quiz, words] = await Promise.all([
    store!.progressOf(sid),
    store!.findsOf(sid),
    store!.quizAnswersOf(sid),
    store!.wordsOf(sid),
  ]);
  const row = progress.find((p) => p.taleSlug === slug.data);
  const answered = quiz.filter((q) => q.taleSlug === slug.data);
  // The answer key is not in the static page: it comes from here, only for questions already answered.
  const key = answered.length > 0 ? (await deps.facts.taleFacts(slug.data))?.quiz : undefined;
  return json({
    started: row?.startedAt != null,
    readDone: row?.readDone ?? false,
    finds: finds.filter((f) => f.taleSlug === slug.data).map((f) => f.itemId),
    quiz: answered.map((q) => ({ id: q.itemId, firstCorrect: q.firstCorrect, rightIndex: key?.get(q.itemId) ?? -1 })),
    chest: words.map((w) => w.lemmaId),
  });
}

/** POST /api/oqu/bastau {slug}: the server starts the reading timer. */
export async function bastauHandler(store: Store | null, req: Request, now: Date, deps: GameDeps) {
  const g = await guardGame(store, req, now, deps, SlugBody);
  if (!g.ok) return g.res;
  await deps.game.startReading(store!, g.student.studentId, g.body.slug, now);
  return json({ ok: true });
}

/** POST /api/oqu/bitti {slug}: «Оқып болдым». */
export async function bittiHandler(store: Store | null, req: Request, now: Date, deps: GameDeps) {
  const g = await guardGame(store, req, now, deps, SlugBody);
  if (!g.ok) return g.res;
  return json(await deps.game.finishReading(store!, g.student.studentId, g.body.slug, now));
}

/** POST /api/tabu {slug, kind, id}: a hidden object or a secret was found. */
export async function tabuHandler(store: Store | null, req: Request, now: Date, deps: GameDeps) {
  const g = await guardGame(store, req, now, deps, TabuBody);
  if (!g.ok) return g.res;
  const sid = g.student.studentId;
  const { slug, kind, id } = g.body;
  if (!(await started(store!, sid, slug))) return json({ message: OPEN_FIRST }, 409);
  return json(
    kind === "hidden"
      ? await deps.game.foundHidden(store!, sid, slug, id)
      : await deps.game.foundSecret(store!, sid, slug, id),
  );
}

/** POST /api/tapsyrma {slug, id, choice}: an end-of-tale question, only once the tale is read to the end. */
export async function tapsyrmaHandler(store: Store | null, req: Request, now: Date, deps: GameDeps) {
  const g = await guardGame(store, req, now, deps, TapsyrmaBody);
  if (!g.ok) return g.res;
  const sid = g.student.studentId;
  const { slug, id, choice } = g.body;
  const row = await progressRow(store!, sid, slug);
  if (!row?.startedAt) return json({ message: OPEN_FIRST }, 409);
  if (!row.readDone) return json({ message: FINISH_MESSAGE }, 409);
  const r = await deps.game.answerQuiz(store!, sid, slug, id, choice);
  return json({ correct: r.correct, rightIndex: r.rightIndex, points: r.points, total: r.total, badges: r.badges });
}

const OPTIONS = 4;
const normKk = (s: string) => s.trim().toLowerCase();

function shuffled<T>(xs: readonly T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * The right `kk` plus up to 3 other distinct `kk` values (other chest words first, then random
 * glossary entries), shuffled. Distinct by the same trim/lowercase the answer check uses.
 */
function optionsFor(rightKk: string, chestKk: readonly string[], glossaryKk: readonly string[]): string[] {
  const seen = new Set([normKk(rightKk)]);
  const out = [rightKk];
  for (const pool of [chestKk, glossaryKk]) {
    for (const kk of shuffled(pool)) {
      if (out.length >= OPTIONS) break;
      if (seen.has(normKk(kk))) continue;
      seen.add(normKk(kk));
      out.push(kk);
    }
  }
  return shuffled(out);
}

/**
 * GET /api/sandyq → the child's word chest with the game's 4 options per word (shuffled here, so
 * the client never needs the glossary). Words whose entry is gone, unverified or has an empty `kk` are
 * skipped; wrong options come from verified entries only.
 */
export async function sandyqListHandler(store: Store | null, req: Request, now: Date, deps: GameDeps) {
  const g = await guardGet(store, req, now, deps);
  if (!g.ok) return g.res;
  const rows = await store!.wordsOf(g.student.studentId);
  const entries = await Promise.all(rows.map((w) => verifiedEntry(deps, w.lemmaId)));
  const chest = rows.flatMap((w, i) => {
    const e = entries[i];
    const kk = e?.kk.trim();
    return e && kk ? [{ lemmaId: w.lemmaId, lemma: e.lemma, kk, people: e.people, learned: w.learned }] : [];
  });
  const chestKk = chest.map((w) => w.kk);
  // The whole glossary is read only when the chest alone cannot fill the options.
  const glossaryKk =
    new Set(chestKk.map(normKk)).size >= OPTIONS
      ? []
      : Object.values(await deps.glossaryAll())
          .filter((e) => e.verified)
          .map((e) => e.kk.trim())
          .filter(Boolean);
  return json({ words: chest.map((w) => ({ ...w, options: optionsFor(w.kk, chestKk, glossaryKk) })) });
}

/** POST /api/sandyq {lemmaId}: «🧺 Сандыққа» (no points); verified glossary entries only. */
export async function sandyqAddHandler(store: Store | null, req: Request, now: Date, deps: GameDeps) {
  const g = await guardGame(store, req, now, deps, AddBody);
  if (!g.ok) return g.res;
  if (!(await verifiedEntry(deps, g.body.lemmaId))) return badRequest();
  return json(await deps.game.addToChest(store!, g.student.studentId, g.body.lemmaId));
}

/** POST /api/sandyq/jauap {lemmaId, choice}: the word game; the right answer is the glossary `kk`. */
export async function jauapHandler(store: Store | null, req: Request, now: Date, deps: GameDeps) {
  const g = await guardGame(store, req, now, deps, JauapBody);
  if (!g.ok) return g.res;
  const rightKk = (await verifiedEntry(deps, g.body.lemmaId))?.kk.trim();
  if (!rightKk) return badRequest();
  const r = await deps.game.chestAnswer(store!, g.student.studentId, g.body.lemmaId, g.body.choice, rightKk);
  return json({ correct: r.correct, rightKk, points: r.points, total: r.total, badges: r.badges });
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const TOP = 10;
const Period = z.enum(["week", "all"]);

/**
 * GET /api/reiting?period=week|all → the class rating: own row and the top 10. Places go by points
 * (descending), then label (ascending); students with 0 points are included. Labels only, no names.
 */
export async function reitingHandler(store: Store | null, req: Request, now: Date, deps: GameDeps) {
  const g = await guardGet(store, req, now, deps);
  if (!g.ok) return g.res;
  const p = Period.safeParse(new URL(req.url).searchParams.get("period") ?? "all");
  if (!p.success) return badRequest();
  const { classId, studentId } = g.student;
  const since = p.data === "week" ? new Date(now.getTime() - WEEK_MS) : undefined;
  const [cls, students, points, badges] = await Promise.all([
    store!.classById(classId),
    store!.studentsOf(classId),
    store!.classPoints(classId, since),
    store!.classBadges(classId),
  ]);
  if (!cls) return json({ message: LOGIN_FIRST }, 401);
  const pts = new Map(points.map((r) => [r.studentId, r.points]));
  const earned = new Map<string, string[]>();
  for (const b of badges) earned.set(b.studentId, [...(earned.get(b.studentId) ?? []), b.badgeId]);
  const rows = students
    .map((s) => ({
      id: s.id,
      label: studentLabel(cls.name, s.number),
      points: pts.get(s.id) ?? 0,
      badges: earned.get(s.id) ?? [],
    }))
    .sort((a, b) => b.points - a.points || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
  const i = rows.findIndex((r) => r.id === studentId);
  if (i < 0) return json({ message: LOGIN_FIRST }, 401);
  return json({
    me: { label: rows[i].label, points: rows[i].points, place: i + 1 },
    top: rows.slice(0, TOP).map(({ label, points: pt, badges: bs }) => ({ label, points: pt, badges: bs })),
  });
}

/** GET /api/synyp/men → the child's badges and the secrets found so far (target tale and its title). */
export async function synypMenHandler(store: Store | null, req: Request, now: Date, deps: GameDeps) {
  const g = await guardGet(store, req, now, deps);
  if (!g.ok) return g.res;
  const sid = g.student.studentId;
  const [badges, finds, titles] = await Promise.all([store!.badgesOf(sid), store!.findsOf(sid), deps.taleTitles()]);
  const secretFinds = finds.filter((f) => f.kind === "secret");
  const slugs = [...new Set(secretFinds.map((f) => f.taleSlug))];
  const factsBy = new Map(await Promise.all(slugs.map(async (s) => [s, await deps.facts.taleFacts(s)] as const)));
  const secrets: { toSlug: string; title: string }[] = [];
  for (const f of secretFinds) {
    const toSlug = factsBy.get(f.taleSlug)?.secretIds.get(f.itemId);
    if (!toSlug || !Object.hasOwn(titles, toSlug) || secrets.some((x) => x.toSlug === toSlug)) continue;
    secrets.push({ toSlug, title: titles[toSlug] });
  }
  return json({ badges: badges.map((b) => b.badgeId), secrets });
}
