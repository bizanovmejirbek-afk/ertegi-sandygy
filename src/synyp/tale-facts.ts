import "server-only";
import type { Tale } from "@/content/schema";
import { getAllTales, getTale } from "@/lib/content";
import { createGame, type FactsSource, type TaleFacts } from "./game";

export function factsOf(t: Tale): TaleFacts {
  return {
    slug: t.slug,
    people: t.people,
    readingMinutes: t.readingMinutes,
    ...(t.twinOf !== undefined ? { twinOf: t.twinOf } : {}),
    hiddenIds: t.hidden.map((h) => h.id),
    secretIds: new Map(t.secrets.map((s) => [s.id, s.toSlug])),
    quiz: new Map(t.quiz.map((q) => [q.id, q.answer])),
  };
}

export async function taleFacts(slug: string): Promise<TaleFacts | null> {
  const t = await getTale(slug);
  return t ? factsOf(t) : null;
}

async function loadAll(): Promise<TaleFacts[]> {
  const tales = await Promise.all((await getAllTales()).map((s) => getTale(s.slug)));
  return tales.filter((t): t is Tale => t !== null).map(factsOf);
}

// Badges need every tale on every award; tale files do not change in a production build,
// so read them once there (a failed read is not cached). Dev re-reads to pick up imports.
let cached: Promise<TaleFacts[]> | null = null;
export function allTaleFacts(): Promise<TaleFacts[]> {
  if (process.env.NODE_ENV !== "production") return loadAll();
  if (!cached) {
    cached = loadAll();
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}

export const contentFacts: FactsSource = { taleFacts, allTaleFacts };

/** The game wired to the real tale content. */
export const game = createGame(contentFacts);
