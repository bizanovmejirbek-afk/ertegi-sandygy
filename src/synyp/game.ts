// Award rules and badges. Points and badges are computed only here, on the server, from the
// tale facts (built from the tale JSON); nothing the client sends is trusted beyond ids and choices.
// Every award goes through store.addPoints, which is idempotent per (student, reason, ref).
import type { People } from "@/content/schema";
import { BADGES, type BadgeId } from "@/content/badges";
import { PEOPLES } from "@/content/peoples";
import type { Store } from "./store";

export type TaleFacts = {
  slug: string;
  people: People;
  readingMinutes: number;
  twinOf?: string;
  hiddenIds: string[];
  /** secret id -> toSlug */
  secretIds: Map<string, string>;
  /** quiz id -> answer index */
  quiz: Map<string, number>;
};

export type FactsSource = {
  taleFacts(slug: string): Promise<TaleFacts | null>;
  allTaleFacts(): Promise<TaleFacts[]>;
};

export type AwardResult = {
  /** points added by this call */
  points: number;
  /** pointsOf(sid) after the award */
  total: number;
  /** badge ids newly earned by this call */
  badges: string[];
  message?: string;
};

export { BADGES, type BadgeId };

export const POINTS = { read: 10, hidden: 5, secret: 5, quiz: 3, word: 2 } as const;
export const WORDS_FOR_BADGE = 50;
export const SECRETS_FOR_BADGE = 10;
export const READ_SHARE = 0.4;
export const FINISH_MESSAGE = "Ертегіні соңына дейін оқы.";

const norm = (s: string) => s.trim().toLowerCase();

export function createGame(facts: FactsSource) {
  async function checkBadges(store: Store, sid: string): Promise<string[]> {
    const [tales, progress, finds, words, have] = await Promise.all([
      facts.allTaleFacts(),
      store.progressOf(sid),
      store.findsOf(sid),
      store.wordsOf(sid),
      store.badgesOf(sid),
    ]);
    const owned = new Set(have.map((b) => b.badgeId));
    const read = new Set(progress.filter((p) => p.readDone).map((p) => p.taleSlug));
    const bySlug = new Map(tales.map((t) => [t.slug, t]));
    const hiddenFound = new Set(finds.filter((f) => f.kind === "hidden").map((f) => `${f.taleSlug}\u0000${f.itemId}`));
    const secretCount = finds.filter((f) => f.kind === "secret").length;

    const readPeoples = new Set([...read].map((slug) => bySlug.get(slug)?.people).filter(Boolean));
    const earned: Record<BadgeId, boolean> = {
      "soz-anshysy": words.length >= WORDS_FOR_BADGE,
      "tort-halyq": PEOPLES.every((p) => readPeoples.has(p)),
      egizder: tales.some((t) => t.twinOf !== undefined && read.has(t.slug) && read.has(t.twinOf)),
      "qupiya-izdeushi": secretCount >= SECRETS_FOR_BADGE,
      "zerek-koz": tales.some(
        (t) => t.hiddenIds.length > 0 && t.hiddenIds.every((id) => hiddenFound.has(`${t.slug}\u0000${id}`)),
      ),
    };

    const fresh: string[] = [];
    for (const id of Object.keys(BADGES) as BadgeId[]) {
      if (earned[id] && !owned.has(id) && (await store.addBadge(sid, id))) fresh.push(id);
    }
    return fresh;
  }

  async function result(store: Store, sid: string, points: number, message?: string): Promise<AwardResult> {
    const badges = await checkBadges(store, sid);
    const total = await store.pointsOf(sid);
    return message === undefined ? { points, total, badges } : { points, total, badges, message };
  }

  async function award(store: Store, sid: string, reason: keyof typeof POINTS, ref: string): Promise<number> {
    const amount = POINTS[reason];
    return (await store.addPoints(sid, reason, ref, amount)) ? amount : 0;
  }

  return {
    checkBadges,

    async startReading(store: Store, sid: string, slug: string, now: Date): Promise<AwardResult> {
      if (await facts.taleFacts(slug)) await store.startReading(sid, slug, now);
      return result(store, sid, 0);
    },

    async finishReading(store: Store, sid: string, slug: string, now: Date): Promise<AwardResult> {
      const tale = await facts.taleFacts(slug);
      if (!tale) return result(store, sid, 0, FINISH_MESSAGE);
      const row = (await store.progressOf(sid)).find((p) => p.taleSlug === slug);
      const minutes = tale.readingMinutes > 0 ? tale.readingMinutes : 1;
      const need = READ_SHARE * minutes * 60_000;
      if (!row?.startedAt || now.getTime() - row.startedAt.getTime() < need) {
        return result(store, sid, 0, FINISH_MESSAGE);
      }
      await store.markRead(sid, slug, now);
      return result(store, sid, await award(store, sid, "read", slug));
    },

    async foundHidden(store: Store, sid: string, slug: string, itemId: string): Promise<AwardResult> {
      const tale = await facts.taleFacts(slug);
      if (!tale?.hiddenIds.includes(itemId)) return result(store, sid, 0);
      await store.addFind(sid, "hidden", itemId, slug);
      return result(store, sid, await award(store, sid, "hidden", itemId));
    },

    async foundSecret(
      store: Store, sid: string, slug: string, itemId: string,
    ): Promise<AwardResult & { opened?: string }> {
      const toSlug = (await facts.taleFacts(slug))?.secretIds.get(itemId);
      if (toSlug === undefined) return result(store, sid, 0);
      await store.addFind(sid, "secret", itemId, slug);
      return { ...(await result(store, sid, await award(store, sid, "secret", itemId))), opened: toSlug };
    },

    async answerQuiz(
      store: Store, sid: string, slug: string, itemId: string, choice: number,
    ): Promise<AwardResult & { correct: boolean; rightIndex: number }> {
      const rightIndex = (await facts.taleFacts(slug))?.quiz.get(itemId);
      if (rightIndex === undefined) return { ...(await result(store, sid, 0)), correct: false, rightIndex: -1 };
      const correct = choice === rightIndex;
      const first = await store.addQuizAnswer(sid, itemId, slug, correct);
      const points = first && correct ? await award(store, sid, "quiz", itemId) : 0;
      return { ...(await result(store, sid, points)), correct, rightIndex };
    },

    async addToChest(store: Store, sid: string, lemmaId: string): Promise<AwardResult> {
      await store.addWord(sid, lemmaId);
      return result(store, sid, 0);
    },

    async chestAnswer(
      store: Store, sid: string, lemmaId: string, choice: string, rightKk: string,
    ): Promise<AwardResult & { correct: boolean }> {
      const correct = norm(choice) === norm(rightKk);
      const inChest = (await store.wordsOf(sid)).some((w) => w.lemmaId === lemmaId);
      if (!inChest) return { ...(await result(store, sid, 0)), correct };
      if (!correct) {
        // A wrong answer shows the right one: the word's once-only award is spent with 0 points,
        // so clicking through words cannot earn the +2 on the next try.
        await store.addPoints(sid, "word", lemmaId, 0);
        return { ...(await result(store, sid, 0)), correct };
      }
      await store.markLearned(sid, lemmaId);
      return { ...(await result(store, sid, await award(store, sid, "word", lemmaId))), correct };
    },
  };
}

export type Game = ReturnType<typeof createGame>;
