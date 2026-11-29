import "server-only";
import type { StudentResult } from "@/components/teacher/results-csv";
import { TEST_VERSION } from "@/content/test-schema";
import { getStore } from "@/synyp/get-store";
import { loadOwnClass } from "./load-class";

/**
 * The signed-in teacher's class (same ownership rule as loadOwnClass: another teacher's class is a 404)
 * with per-student results by number. Tests count only for the current test version.
 */
export async function loadResults(classId: string) {
  const own = await loadOwnClass(classId);
  if (!own) return null;
  const store = getStore();
  if (!store) return null; // loadOwnClass already returned null in that case
  const [points, tests, perStudent] = await Promise.all([
    store.classPoints(own.cls.id),
    store.classTests(own.cls.id),
    // At most 40 students: plain parallel per-student reads.
    Promise.all(own.students.map((s) => Promise.all([store.progressOf(s.id), store.wordsOf(s.id)]))),
  ]);
  const pointsBy = new Map(points.map((p) => [p.studentId, p.points]));
  const current = tests.filter((t) => t.testVersion === TEST_VERSION);
  const testOf = (sid: string, kind: "pre" | "post") => {
    const t = current.find((x) => x.studentId === sid && x.kind === kind);
    return t ? { score: t.score, total: t.total } : undefined;
  };
  const results: StudentResult[] = own.students.map((s, i) => {
    const [progress, words] = perStudent[i];
    const r: StudentResult = {
      number: s.number,
      talesRead: progress.filter((p) => p.readDone).length,
      points: pointsBy.get(s.id) ?? 0,
      words: words.length,
    };
    const pre = testOf(s.id, "pre");
    const post = testOf(s.id, "post");
    if (pre) r.pre = pre;
    if (post) r.post = post;
    return r;
  });
  return { ...own, results };
}
