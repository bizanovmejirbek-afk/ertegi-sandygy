// Storage interface for classes and students. Implemented in memory (tests, e2e)
// and on Supabase (server only).

export type ClassRow = {
  id: string;
  teacherId: string;
  code: string;
  name: string;
  studentCount: number;
  sessionVersion: number;
  postTestOpen: boolean;
  /** Owl retellings per child per day (0–5, default 5). The teacher may only lower it. */
  aiStudentLimit: number;
  /** Owl retellings per class per day (0–150, default 150). */
  aiClassLimit: number;
};

export type AiSettings = { siteDailyLimit: number; monthlyBudgetUsd: number };
export const AI_LIMITS = { perStudentMax: 5, perClassMax: 150 } as const;

export type StudentRow = {
  id: string;
  classId: string;
  number: number;
  secretHash: string;
};

export type ProgressRow = {
  taleSlug: string;
  startedAt: Date | null;
  readDone: boolean;
  readAt: Date | null;
};
export type FindRow = { kind: "hidden" | "secret"; itemId: string; taleSlug: string; at: Date };
export type QuizAnswerRow = { itemId: string; taleSlug: string; firstCorrect: boolean; at: Date };
export type WordRow = { lemmaId: string; learned: boolean; addedAt: Date };
export type BadgeRow = { badgeId: string; earnedAt: Date };
export type TestRow = {
  kind: "pre" | "post";
  testVersion: string;
  answers: number[];
  score: number;
  total: number;
  takenAt: Date;
};

/**
 * Store contract (both implementations follow it):
 * - insertClass throws on a duplicate class code (callers need not retry); it is all-or-nothing:
 *   if the students cannot be stored, the class is not stored either.
 * - setSecretHash and bumpSessionVersion throw Error("not found") for an unknown id.
 * - studentsOf is ordered by number ascending; classesOf by creation order.
 * - failuresSince counts failures with at >= since.
 * - hitsSince counts hits under a key with at >= since (rate limiting).
 * - classByCode, classById, studentById and teacherById return null when nothing matches.
 * Game methods:
 * - Every add and save insert returns true when a row was stored and false when the key already existed
 *   (nothing is changed then); it never throws on a duplicate.
 * - startReading keeps the first started_at and returns it; markRead and markLearned return true only
 *   on the false->true change (markRead creates the progress row if missing; markLearned is false for
 *   a word that is not in the chest).
 * - addPoints is idempotent per (studentId, reason, ref); pointsOf sums amounts with at >= since.
 * - classPoints returns every student of the class (0 when none); classBadges and classTests cover the
 *   class's students. An unknown class gives [].
 * - Order: progressOf by taleSlug; findsOf by kind, itemId; quizAnswersOf by itemId; wordsOf by lemmaId;
 *   badgesOf by badgeId; testsOf by kind, testVersion; classBadges by studentId, badgeId;
 *   classTests by studentId, kind, testVersion (plain string comparison; Supabase reads page through
 *   PostgREST's 1000-row cap with the same unique order).
 * - setPostTestOpen throws Error("not found") for an unknown class.
 * - A teachers row exists only for invited teachers (inviteTeacher) and for ADMIN_EMAILS users.
 */
export interface Store {
  upsertTeacher(id: string, email: string): Promise<void>;
  teacherById(id: string): Promise<{ id: string; email: string } | null>;
  insertClass(
    c: Omit<ClassRow, "id" | "sessionVersion" | "postTestOpen" | "aiStudentLimit" | "aiClassLimit">,
    students: { number: number; secretHash: string }[],
  ): Promise<ClassRow>;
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
  hit(key: string, at: Date): Promise<void>;
  hitsSince(key: string, since: Date): Promise<number>;

  startReading(studentId: string, taleSlug: string, at: Date): Promise<{ startedAt: Date }>;
  progressOf(studentId: string): Promise<ProgressRow[]>;
  markRead(studentId: string, taleSlug: string, at: Date): Promise<boolean>;
  addFind(studentId: string, kind: "hidden" | "secret", itemId: string, taleSlug: string): Promise<boolean>;
  findsOf(studentId: string): Promise<FindRow[]>;
  addQuizAnswer(studentId: string, itemId: string, taleSlug: string, firstCorrect: boolean): Promise<boolean>;
  quizAnswersOf(studentId: string): Promise<QuizAnswerRow[]>;
  addWord(studentId: string, lemmaId: string): Promise<boolean>;
  wordsOf(studentId: string): Promise<WordRow[]>;
  markLearned(studentId: string, lemmaId: string): Promise<boolean>;
  addPoints(studentId: string, reason: string, ref: string, amount: number): Promise<boolean>;
  pointsOf(studentId: string, since?: Date): Promise<number>;
  classPoints(classId: string, since?: Date): Promise<{ studentId: string; points: number }[]>;
  addBadge(studentId: string, badgeId: string): Promise<boolean>;
  badgesOf(studentId: string): Promise<BadgeRow[]>;
  classBadges(classId: string): Promise<{ studentId: string; badgeId: string }[]>;
  saveTest(
    studentId: string, kind: "pre" | "post", version: string, answers: number[], score: number, total: number,
  ): Promise<boolean>;
  testsOf(studentId: string): Promise<TestRow[]>;
  classTests(classId: string): Promise<({ studentId: string } & TestRow)[]>;
  setPostTestOpen(classId: string, open: boolean): Promise<void>;

  /*
   * «Ақылды үкі» usage. A call is reserved before Claude is asked, so parallel asks are counted;
   * finishAiCall(id, false, 0, 0) deletes the reservation (a failed call does not use up a try).
   * Days are "YYYY-MM-DD" strings (Asia/Almaty date).
   */
  reserveAiCall(studentId: string, classId: string, day: string): Promise<number>;
  finishAiCall(id: number, ok: boolean, inputTokens: number, outputTokens: number): Promise<void>;
  /** upToId counts only calls with id ≤ upToId: the rank of a reservation, so parallel asks can't all pass. */
  aiCallsCount(q: { studentId?: string; classId?: string; day: string; upToId?: number }): Promise<number>;
  /** Month that starts on monthStart ("YYYY-MM-01"): calls = answered calls; tokens include billed failures. */
  aiMonthTotals(monthStart: string): Promise<{ calls: number; input: number; output: number }>;
  aiSettings(): Promise<AiSettings>;
  setAiSettings(s: AiSettings): Promise<void>;
  /** Throws for an unknown class ("not found") or out-of-range limits (0–5, 0–150). */
  setClassAiLimits(classId: string, perStudent: number, perClass: number): Promise<void>;
}
