import { describe, expect, it } from "vitest";
import { createMemoryStore } from "@/synyp/memory-store";
import type { Store } from "@/synyp/store";
import { BADGES, createGame, type FactsSource, type TaleFacts } from "@/synyp/game";

const MSG = "Ертегіні соңына дейін оқы.";
const MIN = 60_000;
const T0 = new Date("2026-11-29T10:00:00Z");
const at = (ms: number) => new Date(T0.getTime() + ms);

function tale(slug: string, people: TaleFacts["people"], extra: Partial<TaleFacts> = {}): TaleFacts {
  return {
    slug,
    people,
    readingMinutes: 6,
    hiddenIds: [],
    secretIds: new Map(),
    quiz: new Map(),
    ...extra,
  };
}

const secrets = new Map(
  Array.from({ length: 12 }, (_, i) => [`s${i}`, i % 2 ? "uz-tale" : "tt-tale"] as [string, string]),
);
const TALES: TaleFacts[] = [
  tale("kz-tale", "kz", {
    hiddenIds: ["h1", "h2"],
    secretIds: secrets,
    quiz: new Map([["q1", 2], ["q2", 0]]),
  }),
  tale("uz-tale", "uz", { twinOf: "kz-tale", hiddenIds: ["h3"] }),
  tale("tt-tale", "tt"),
  tale("kg-tale", "kg", { readingMinutes: 0 }),
  tale("kz-other", "kz"),
];
const facts: FactsSource = {
  async taleFacts(slug) {
    return TALES.find((t) => t.slug === slug) ?? null;
  },
  async allTaleFacts() {
    return TALES;
  },
};

async function setup() {
  const store = createMemoryStore();
  const c = await store.insertClass(
    { teacherId: "t", code: "ALMA-5B", name: "5Б", studentCount: 1 },
    [{ number: 1, secretHash: "a" }],
  );
  const [a] = await store.studentsOf(c.id);
  return { store, sid: a.id, g: createGame(facts) };
}

async function read(g: ReturnType<typeof createGame>, store: Store, sid: string, slug: string) {
  await g.startReading(store, sid, slug, T0);
  return g.finishReading(store, sid, slug, at(10 * MIN));
}

describe("game awards", () => {
  it("awards are idempotent", async () => {
    const { store, sid, g } = await setup();
    expect((await read(g, store, sid, "kz-tale")).points).toBe(10);
    expect((await read(g, store, sid, "kz-tale")).points).toBe(0);
    expect((await g.foundHidden(store, sid, "kz-tale", "h1")).points).toBe(5);
    expect((await g.foundHidden(store, sid, "kz-tale", "h1")).points).toBe(0);
    expect((await g.foundSecret(store, sid, "kz-tale", "s0")).points).toBe(5);
    expect((await g.foundSecret(store, sid, "kz-tale", "s0")).points).toBe(0);
    expect((await g.answerQuiz(store, sid, "kz-tale", "q1", 2)).points).toBe(3);
    expect((await g.answerQuiz(store, sid, "kz-tale", "q1", 2)).points).toBe(0);
    await g.addToChest(store, sid, "w1");
    expect((await g.chestAnswer(store, sid, "w1", "бала", "Бала")).points).toBe(2);
    expect((await g.chestAnswer(store, sid, "w1", "бала", "Бала")).points).toBe(0);
    const r = await g.addToChest(store, sid, "w1");
    expect(r.points).toBe(0);
    expect(r.total).toBe(10 + 5 + 5 + 3 + 2);
    expect(await store.pointsOf(sid)).toBe(25);
  });

  it("finish needs 40% of readingMinutes since start", async () => {
    const { store, sid, g } = await setup();
    await g.startReading(store, sid, "kz-tale", T0);
    const early = await g.finishReading(store, sid, "kz-tale", at(10_000));
    expect(early).toEqual({ points: 0, total: 0, badges: [], message: MSG });
    const ok = await g.finishReading(store, sid, "kz-tale", at(2 * MIN + 30_000));
    expect(ok.points).toBe(10);
    expect(ok.total).toBe(10);
    expect(ok.message).toBeUndefined();
    expect((await store.progressOf(sid)).find((p) => p.taleSlug === "kz-tale")?.readDone).toBe(true);
  });

  it("finish without a start gives 0 and the message", async () => {
    const { store, sid, g } = await setup();
    const r = await g.finishReading(store, sid, "kz-tale", at(60 * MIN));
    expect(r.points).toBe(0);
    expect(r.message).toBe(MSG);
    expect(await store.progressOf(sid)).toEqual([]);
  });

  it("readingMinutes 0 counts as 1 minute", async () => {
    const { store, sid, g } = await setup();
    await g.startReading(store, sid, "kg-tale", T0);
    expect((await g.finishReading(store, sid, "kg-tale", at(20_000))).message).toBe(MSG);
    expect((await g.finishReading(store, sid, "kg-tale", at(24_000))).points).toBe(10);
  });

  it("unknown tale or hidden id gives 0", async () => {
    const { store, sid, g } = await setup();
    expect((await g.foundHidden(store, sid, "kz-tale", "h3")).points).toBe(0);
    expect((await g.foundHidden(store, sid, "kz-tale", "nope")).points).toBe(0);
    expect((await g.foundHidden(store, sid, "nope", "h1")).points).toBe(0);
    expect(await store.findsOf(sid)).toEqual([]);
    await g.startReading(store, sid, "nope", T0);
    expect(await store.progressOf(sid)).toEqual([]);
  });

  it("foundSecret returns opened even the second time", async () => {
    const { store, sid, g } = await setup();
    expect(await g.foundSecret(store, sid, "kz-tale", "s1")).toMatchObject({ points: 5, opened: "uz-tale" });
    expect(await g.foundSecret(store, sid, "kz-tale", "s1")).toMatchObject({ points: 0, opened: "uz-tale" });
    const bad = await g.foundSecret(store, sid, "kz-tale", "zz");
    expect(bad.points).toBe(0);
    expect(bad.opened).toBeUndefined();
  });

  it("quiz: wrong then right gives 0; right first gives +3; second answer never changes it", async () => {
    const { store, sid, g } = await setup();
    const wrong = await g.answerQuiz(store, sid, "kz-tale", "q1", 0);
    expect(wrong).toMatchObject({ correct: false, rightIndex: 2, points: 0 });
    const right = await g.answerQuiz(store, sid, "kz-tale", "q1", 2);
    expect(right).toMatchObject({ correct: true, rightIndex: 2, points: 0, total: 0 });
    expect((await g.answerQuiz(store, sid, "kz-tale", "q2", 0)).points).toBe(3);
    expect((await g.answerQuiz(store, sid, "kz-tale", "q2", 1)).points).toBe(0);
    expect(await store.pointsOf(sid)).toBe(3);
    expect(await g.answerQuiz(store, sid, "kz-tale", "q9", 0)).toMatchObject({
      correct: false,
      rightIndex: -1,
      points: 0,
    });
  });

  it("chestAnswer: trimmed, case-insensitive; 0 when not in chest; marks learned", async () => {
    const { store, sid, g } = await setup();
    expect((await g.chestAnswer(store, sid, "w1", "Бала", "Бала")).points).toBe(0);
    await g.addToChest(store, sid, "w1");
    await g.addToChest(store, sid, "w2");
    expect((await g.chestAnswer(store, sid, "w1", "  бАЛА ", "Бала"))).toMatchObject({ points: 2, correct: true });
    expect((await store.wordsOf(sid)).find((w) => w.lemmaId === "w1")?.learned).toBe(true);
    expect((await store.wordsOf(sid)).find((w) => w.lemmaId === "w2")?.learned).toBe(false);
  });

  it("chestAnswer: +2 only when the first answer is right; a wrong first answer burns the word", async () => {
    const { store, sid, g } = await setup();
    await g.addToChest(store, sid, "w1");
    const wrong = await g.chestAnswer(store, sid, "w1", "Ата", "Бала");
    expect(wrong).toMatchObject({ correct: false, points: 0, total: 0 });
    expect((await store.wordsOf(sid))[0].learned).toBe(false);
    // The answer was shown after the wrong try: right now is learned, but earns nothing.
    const right = await g.chestAnswer(store, sid, "w1", "Бала", "Бала");
    expect(right).toMatchObject({ correct: true, points: 0, total: 0 });
    expect((await store.wordsOf(sid))[0].learned).toBe(true);
    expect(await store.pointsOf(sid)).toBe(0);
  });
});

describe("game badges", () => {
  it("4 peoples read -> tort-halyq", async () => {
    const { store, sid, g } = await setup();
    await read(g, store, sid, "kz-tale");
    await read(g, store, sid, "tt-tale");
    await read(g, store, sid, "kz-other");
    expect((await store.badgesOf(sid)).map((b) => b.badgeId)).not.toContain("tort-halyq");
    await g.startReading(store, sid, "uz-tale", T0);
    await g.startReading(store, sid, "kg-tale", T0);
    expect((await g.finishReading(store, sid, "kg-tale", at(10 * MIN))).badges).toEqual([]);
    // uz-tale is the twin of kz-tale, so both badges come at once
    const r = await g.finishReading(store, sid, "uz-tale", at(10 * MIN));
    expect(r.badges.sort()).toEqual(["egizder", "tort-halyq"]);
    expect(BADGES["tort-halyq"]).toBe("Төрт халықтың ертегішісі");
  });

  it("both twins read -> egizder", async () => {
    const { store, sid, g } = await setup();
    expect((await read(g, store, sid, "uz-tale")).badges).toEqual([]);
    expect((await read(g, store, sid, "kz-tale")).badges).toEqual(["egizder"]);
    expect((await read(g, store, sid, "kz-tale")).badges).toEqual([]);
    expect(BADGES.egizder).toBe("Егіздерді тапқан");
  });

  it("all hidden objects of a tale -> zerek-koz", async () => {
    const { store, sid, g } = await setup();
    expect((await g.foundHidden(store, sid, "kz-tale", "h1")).badges).toEqual([]);
    expect((await g.foundHidden(store, sid, "kz-tale", "h2")).badges).toEqual(["zerek-koz"]);
    expect(BADGES["zerek-koz"]).toBe("Зерек көз");
  });

  it("50 chest words -> soz-anshysy", async () => {
    const { store, sid, g } = await setup();
    for (let i = 0; i < 49; i++) expect((await g.addToChest(store, sid, `w${i}`)).badges).toEqual([]);
    const r = await g.addToChest(store, sid, "w49");
    expect(r).toEqual({ points: 0, total: 0, badges: ["soz-anshysy"] });
    expect(BADGES["soz-anshysy"]).toBe("Сөз аңшысы");
  });

  it("10 secrets -> qupiya-izdeushi", async () => {
    const { store, sid, g } = await setup();
    for (let i = 0; i < 9; i++) expect((await g.foundSecret(store, sid, "kz-tale", `s${i}`)).badges).toEqual([]);
    const r = await g.foundSecret(store, sid, "kz-tale", "s9");
    expect(r.badges).toEqual(["qupiya-izdeushi"]);
    expect(r.total).toBe(50);
    expect(BADGES["qupiya-izdeushi"]).toBe("Құпия іздеуші");
    expect(await g.checkBadges(store, sid)).toEqual([]);
  });
});
