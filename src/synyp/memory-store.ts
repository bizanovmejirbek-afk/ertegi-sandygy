import type {
  BadgeRow, ClassRow, FindRow, ProgressRow, QuizAnswerRow, StudentRow, Store, TestRow, WordRow,
} from "./store";

export type MemorySeed = {
  classes: (Omit<ClassRow, "postTestOpen"> & { postTestOpen?: boolean })[];
  students: StudentRow[];
};

export function createMemoryStore(seed?: MemorySeed): Store {
  const teachers = new Map<string, string>();
  const classes = new Map<string, ClassRow>();
  const students = new Map<string, StudentRow>();
  const failures = new Map<string, Date[]>();
  const hits = new Map<string, Date[]>();

  for (const c of seed?.classes ?? []) classes.set(c.id, { ...c, postTestOpen: c.postTestOpen ?? false });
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
  const cd = (d: Date | null) => (d ? new Date(d) : null);
  const copyTest = (t: TestRow): TestRow => ({ ...t, answers: [...t.answers], takenAt: new Date(t.takenAt) });

  const copyClass =(c: ClassRow | undefined): ClassRow | null => (c ? { ...c } : null);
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
      const row: ClassRow = { ...c, id: crypto.randomUUID(), sessionVersion: 1, postTestOpen: false };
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
      return of(progress, sid).map((p) => ({ ...p, startedAt: cd(p.startedAt), readAt: cd(p.readAt) }));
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
      return of(finds, sid).map((f) => ({ ...f, at: new Date(f.at) }));
    },
    async addQuizAnswer(sid, itemId, slug, firstCorrect) {
      const key = k(sid, itemId);
      if (quiz.has(key)) return false;
      quiz.set(key, { itemId, taleSlug: slug, firstCorrect, at: new Date() });
      return true;
    },
    async quizAnswersOf(sid) {
      return of(quiz, sid).map((q) => ({ ...q, at: new Date(q.at) }));
    },
    async addWord(sid, lemmaId) {
      const key = k(sid, lemmaId);
      if (words.has(key)) return false;
      words.set(key, { lemmaId, learned: false, addedAt: new Date() });
      return true;
    },
    async wordsOf(sid) {
      return of(words, sid).map((w) => ({ ...w, addedAt: new Date(w.addedAt) }));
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
      return of(badges, sid).map((b) => ({ ...b, earnedAt: new Date(b.earnedAt) }));
    },
    async classBadges(classId) {
      return sidsOf(classId).flatMap((studentId) =>
        of(badges, studentId).map((b) => ({ studentId, badgeId: b.badgeId })),
      );
    },
    async saveTest(sid, kind, version, answers, score, total) {
      const key = k(sid, kind, version);
      if (tests.has(key)) return false;
      tests.set(key, { kind, testVersion: version, answers: [...answers], score, total, takenAt: new Date() });
      return true;
    },
    async testsOf(sid) {
      return of(tests, sid).map(copyTest);
    },
    async classTests(classId) {
      return sidsOf(classId).flatMap((studentId) =>
        of(tests, studentId).map((t) => ({ studentId, ...copyTest(t) })),
      );
    },
    async setPostTestOpen(classId, open) {
      const c = classes.get(classId);
      if (!c) throw new Error("not found");
      c.postTestOpen = open;
    },
  };
}
