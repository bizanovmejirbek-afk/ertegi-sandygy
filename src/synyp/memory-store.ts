import { AI_LIMITS } from "./store";
import type {
  AiSettings, BadgeRow, ClassRow, FindRow, ProgressRow, QuizAnswerRow, StudentRow, Store, TestRow, WordRow,
} from "./store";

export type MemorySeed = {
  classes: (Omit<ClassRow, "postTestOpen" | "aiStudentLimit" | "aiClassLimit"> &
    Partial<Pick<ClassRow, "postTestOpen" | "aiStudentLimit" | "aiClassLimit">>)[];
  students: StudentRow[];
  /** e2e only: test results already taken (a child past the pre-test). Answers are not kept. */
  tests?: { studentId: string; kind: "pre" | "post"; testVersion: string }[];
  /** e2e only: readings started long ago, so «Оқып болдым» passes the 40% rule without waiting. */
  progress?: { studentId: string; taleSlug: string; startedAt: string }[];
};

export function createMemoryStore(seed?: MemorySeed): Store {
  const teachers = new Map<string, string>();
  const classes = new Map<string, ClassRow>();
  const students = new Map<string, StudentRow>();
  const failures = new Map<string, Date[]>();
  const hits = new Map<string, Date[]>();

  for (const c of seed?.classes ?? []) {
    classes.set(c.id, {
      ...c,
      postTestOpen: c.postTestOpen ?? false,
      aiStudentLimit: c.aiStudentLimit ?? AI_LIMITS.perStudentMax,
      aiClassLimit: c.aiClassLimit ?? AI_LIMITS.perClassMax,
    });
  }
  for (const s of seed?.students ?? []) students.set(s.id, { ...s });

  const progress = new Map<string, ProgressRow>();
  const finds = new Map<string, FindRow>();
  const quiz = new Map<string, QuizAnswerRow>();
  const words = new Map<string, WordRow>();
  const points = new Map<string, { sid: string; amount: number; at: Date }>();
  const badges = new Map<string, BadgeRow>();
  const tests = new Map<string, TestRow>();
  // Keys are student id + NUL-separated parts, so a student's rows share a prefix.
  const k = (...parts: string[]) => parts.join("\u0000");
  const of = <T>(m: Map<string, T>, sid: string): T[] =>
    [...m.entries()].filter(([key]) => key.startsWith(sid + "\u0000")).map(([, v]) => v);
  const sidsOf = (classId: string) =>
    [...students.values()]
      .filter((s) => s.classId === classId)
      .sort((a, b) => a.number - b.number)
      .map((s) => s.id);
  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const tkey = (t: TestRow) => t.kind + "\u0000" + t.testVersion;
  const cd = (d: Date | null) => (d ? new Date(d) : null);
  const copyTest = (t: TestRow): TestRow => ({ ...t, answers: [...t.answers], takenAt: new Date(t.takenAt) });

  for (const t of seed?.tests ?? []) {
    tests.set(k(t.studentId, t.kind, t.testVersion), {
      kind: t.kind, testVersion: t.testVersion, answers: [], score: 0, total: 0, takenAt: new Date(0),
    });
  }
  for (const p of seed?.progress ?? []) {
    progress.set(k(p.studentId, p.taleSlug), {
      taleSlug: p.taleSlug, startedAt: new Date(p.startedAt), readDone: false, readAt: null,
    });
  }

  type AiCall = { studentId: string; classId: string; day: string; ok: boolean; input: number; output: number };
  const aiCalls = new Map<number, AiCall>();
  let aiNext = 1;
  let settings: AiSettings = { siteDailyLimit: 500, monthlyBudgetUsd: 5 };

  const copyClass = (c: ClassRow | undefined): ClassRow | null => (c ? { ...c } : null);
  const copyStudent = (s: StudentRow | undefined): StudentRow | null => (s ? { ...s } : null);

  return {
    async upsertTeacher(id, email) {
      teachers.set(id, email);
    },
    async teacherById(id) {
      const email = teachers.get(id);
      return email === undefined ? null : { id, email };
    },
    async insertClass(c, rows) {
      for (const existing of classes.values()) {
        if (existing.code === c.code) throw new Error("classes: duplicate code");
      }
      const row: ClassRow = {
        ...c, id: crypto.randomUUID(), sessionVersion: 1, postTestOpen: false,
        aiStudentLimit: AI_LIMITS.perStudentMax, aiClassLimit: AI_LIMITS.perClassMax,
      };
      classes.set(row.id, row);
      for (const s of rows) {
        const id = crypto.randomUUID();
        students.set(id, { id, classId: row.id, number: s.number, secretHash: s.secretHash });
      }
      return { ...row };
    },
    async classByCode(code) {
      for (const c of classes.values()) if (c.code === code) return { ...c };
      return null;
    },
    async classById(id) {
      return copyClass(classes.get(id));
    },
    async classesOf(teacherId) {
      return [...classes.values()].filter((c) => c.teacherId === teacherId).map((c) => ({ ...c }));
    },
    async codeTaken(code) {
      for (const c of classes.values()) if (c.code === code) return true;
      return false;
    },
    async studentsOf(classId) {
      return [...students.values()]
        .filter((s) => s.classId === classId)
        .sort((a, b) => a.number - b.number)
        .map((s) => ({ ...s }));
    },
    async studentById(id) {
      return copyStudent(students.get(id));
    },
    async setSecretHash(studentId, hash) {
      const s = students.get(studentId);
      if (!s) throw new Error("not found");
      s.secretHash = hash;
    },
    async bumpSessionVersion(classId) {
      const c = classes.get(classId);
      if (!c) throw new Error("not found");
      c.sessionVersion += 1;
      return c.sessionVersion;
    },
    async addFailure(studentId, at) {
      failures.set(studentId, [...(failures.get(studentId) ?? []), new Date(at)]);
    },
    async failuresSince(studentId, since) {
      return (failures.get(studentId) ?? []).filter((d) => d >= since).length;
    },
    async clearFailures(studentId) {
      failures.delete(studentId);
    },
    async hit(key, at) {
      hits.set(key, [...(hits.get(key) ?? []), new Date(at)]);
    },
    async hitsSince(key, since) {
      return (hits.get(key) ?? []).filter((d) => d >= since).length;
    },
    async startReading(sid, slug, at) {
      const key = k(sid, slug);
      const cur = progress.get(key);
      if (!cur) progress.set(key, { taleSlug: slug, startedAt: new Date(at), readDone: false, readAt: null });
      else if (!cur.startedAt) cur.startedAt = new Date(at);
      return { startedAt: new Date(progress.get(key)!.startedAt!) };
    },
    async progressOf(sid) {
      return of(progress, sid).sort((a, b) => cmp(a.taleSlug, b.taleSlug)).map((p) => ({ ...p, startedAt: cd(p.startedAt), readAt: cd(p.readAt) }));
    },
    async markRead(sid, slug, at) {
      const key = k(sid, slug);
      const cur = progress.get(key);
      if (cur?.readDone) return false;
      if (cur) {
        cur.readDone = true;
        cur.readAt = new Date(at);
      } else {
        progress.set(key, { taleSlug: slug, startedAt: null, readDone: true, readAt: new Date(at) });
      }
      return true;
    },
    async addFind(sid, kind, itemId, slug) {
      const key = k(sid, kind, itemId);
      if (finds.has(key)) return false;
      finds.set(key, { kind, itemId, taleSlug: slug, at: new Date() });
      return true;
    },
    async findsOf(sid) {
      return of(finds, sid).sort((a, b) => cmp(a.kind + "\u0000" + a.itemId, b.kind + "\u0000" + b.itemId)).map((f) => ({ ...f, at: new Date(f.at) }));
    },
    async addQuizAnswer(sid, itemId, slug, firstCorrect) {
      const key = k(sid, itemId);
      if (quiz.has(key)) return false;
      quiz.set(key, { itemId, taleSlug: slug, firstCorrect, at: new Date() });
      return true;
    },
    async quizAnswersOf(sid) {
      return of(quiz, sid).sort((a, b) => cmp(a.itemId, b.itemId)).map((q) => ({ ...q, at: new Date(q.at) }));
    },
    async addWord(sid, lemmaId) {
      const key = k(sid, lemmaId);
      if (words.has(key)) return false;
      words.set(key, { lemmaId, learned: false, addedAt: new Date() });
      return true;
    },
    async wordsOf(sid) {
      return of(words, sid).sort((a, b) => cmp(a.lemmaId, b.lemmaId)).map((w) => ({ ...w, addedAt: new Date(w.addedAt) }));
    },
    async markLearned(sid, lemmaId) {
      const w = words.get(k(sid, lemmaId));
      if (!w || w.learned) return false;
      w.learned = true;
      return true;
    },
    async addPoints(sid, reason, ref, amount) {
      const key = k(sid, reason, ref);
      if (points.has(key)) return false;
      points.set(key, { sid, amount, at: new Date() });
      return true;
    },
    async pointsOf(sid, since) {
      let sum = 0;
      for (const p of points.values()) if (p.sid === sid && (!since || p.at >= since)) sum += p.amount;
      return sum;
    },
    async classPoints(classId, since) {
      const ids = sidsOf(classId);
      const sums = new Map(ids.map((id) => [id, 0]));
      for (const p of points.values()) {
        if (sums.has(p.sid) && (!since || p.at >= since)) sums.set(p.sid, sums.get(p.sid)! + p.amount);
      }
      return ids.map((studentId) => ({ studentId, points: sums.get(studentId)! }));
    },
    async addBadge(sid, badgeId) {
      const key = k(sid, badgeId);
      if (badges.has(key)) return false;
      badges.set(key, { badgeId, earnedAt: new Date() });
      return true;
    },
    async badgesOf(sid) {
      return of(badges, sid).sort((a, b) => cmp(a.badgeId, b.badgeId)).map((b) => ({ ...b, earnedAt: new Date(b.earnedAt) }));
    },
    async classBadges(classId) {
      return [...sidsOf(classId)].sort(cmp).flatMap((studentId) =>
        of(badges, studentId).sort((a, b) => cmp(a.badgeId, b.badgeId)).map((b) => ({ studentId, badgeId: b.badgeId })),
      );
    },
    async saveTest(sid, kind, version, answers, score, total) {
      const key = k(sid, kind, version);
      if (tests.has(key)) return false;
      tests.set(key, { kind, testVersion: version, answers: [...answers], score, total, takenAt: new Date() });
      return true;
    },
    async testsOf(sid) {
      return of(tests, sid).sort((a, b) => cmp(tkey(a), tkey(b))).map(copyTest);
    },
    async classTests(classId) {
      return [...sidsOf(classId)].sort(cmp).flatMap((studentId) =>
        of(tests, studentId).sort((a, b) => cmp(tkey(a), tkey(b))).map((t) => ({ studentId, ...copyTest(t) })),
      );
    },
    async setPostTestOpen(classId, open) {
      const c = classes.get(classId);
      if (!c) throw new Error("not found");
      c.postTestOpen = open;
    },
    async reserveAiCall(studentId, classId, day) {
      const id = aiNext++;
      aiCalls.set(id, { studentId, classId, day, ok: false, input: 0, output: 0 });
      return id;
    },
    async finishAiCall(id, ok, inputTokens, outputTokens) {
      const c = aiCalls.get(id);
      if (!c) return;
      if (!ok && inputTokens === 0 && outputTokens === 0) {
        aiCalls.delete(id);
        return;
      }
      Object.assign(c, { ok, input: inputTokens, output: outputTokens });
    },
    async aiCallsCount(q) {
      let n = 0;
      for (const [id, c] of aiCalls) {
        if (c.day !== q.day) continue;
        if (q.upToId !== undefined && id > q.upToId) continue;
        if (q.studentId && c.studentId !== q.studentId) continue;
        if (q.classId && c.classId !== q.classId) continue;
        n++;
      }
      return n;
    },
    async aiMonthTotals(monthStart) {
      const prefix = monthStart.slice(0, 7);
      const t = { calls: 0, input: 0, output: 0 };
      for (const c of aiCalls.values()) {
        if (!c.day.startsWith(prefix)) continue;
        if (c.ok) t.calls++;
        t.input += c.input;
        t.output += c.output;
      }
      return t;
    },
    async aiSettings() {
      return { ...settings };
    },
    async setAiSettings(s) {
      if (!(s.siteDailyLimit >= 0) || !(s.monthlyBudgetUsd >= 0)) throw new Error("ai_settings: negative value");
      settings = { ...s };
    },
    async setClassAiLimits(classId, perStudent, perClass) {
      const c = classes.get(classId);
      if (!c) throw new Error("not found");
      const ok = (v: number, max: number) => Number.isInteger(v) && v >= 0 && v <= max;
      if (!ok(perStudent, AI_LIMITS.perStudentMax) || !ok(perClass, AI_LIMITS.perClassMax)) {
        throw new Error("classes: ai limit out of range");
      }
      c.aiStudentLimit = perStudent;
      c.aiClassLimit = perClass;
    },
  };
}
