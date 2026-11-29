import "server-only";
import { createClient } from "@supabase/supabase-js";
import { fetchAll } from "./paging";
import type {
  BadgeRow, ClassRow, FindRow, ProgressRow, QuizAnswerRow, StudentRow, Store, TestRow, WordRow,
} from "./store";

type ClassDb = {
  id: string; teacher_id: string; code: string; name: string;
  student_count: number; session_version: number; post_test_open: boolean;
  ai_student_limit: number; ai_class_limit: number;
};
type StudentDb = { id: string; class_id: string; number: number; secret_hash: string };

const toClass = (r: ClassDb): ClassRow => ({
  id: r.id, teacherId: r.teacher_id, code: r.code, name: r.name,
  studentCount: r.student_count, sessionVersion: r.session_version, postTestOpen: r.post_test_open,
  aiStudentLimit: r.ai_student_limit, aiClassLimit: r.ai_class_limit,
});
const toStudent = (r: StudentDb): StudentRow => ({
  id: r.id, classId: r.class_id, number: r.number, secretHash: r.secret_hash,
});

// Ids in the URL come from users; a non-uuid would make Postgres fail (22P02), so it simply matches nothing.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(table: string, error: { message: string }): never {
  throw new Error(`${table}: ${error.message}`);
}

// Postgres unique_violation: a duplicate key means "already stored", not a failure.
const DUPLICATE = "23505";
const day = (v: string | null): Date | null => (v ? new Date(v) : null);

type ProgressDb = { tale_slug: string; started_at: string | null; read_done: boolean; read_at: string | null };
type FindDb = { kind: "hidden" | "secret"; item_id: string; tale_slug: string; at: string };
type QuizDb = { item_id: string; tale_slug: string; first_correct: boolean; at: string };
type WordDb = { lemma_id: string; learned: boolean; added_at: string };
type BadgeDb = { student_id: string; badge_id: string; earned_at: string };
type TestDb = {
  student_id: string; kind: "pre" | "post"; test_version: string; answers: number[];
  score: number; total: number; taken_at: string;
};
const toTest = (r: TestDb): TestRow => ({
  kind: r.kind, testVersion: r.test_version, answers: r.answers, score: r.score, total: r.total,
  takenAt: new Date(r.taken_at),
});

export function createSupabaseStore(url: string, secretKey: string): Store {
  const db = createClient(url, secretKey, { auth: { persistSession: false } });

  async function maybeOne<T>(table: string, column: string, value: string): Promise<T | null> {
    const { data, error } = await db.from(table).select("*").eq(column, value).maybeSingle();
    if (error) fail(table, error);
    return (data as T | null) ?? null;
  }

  // Inserts one row; true when stored, false on a duplicate key, throws on any other error.
  async function insertOnce(table: string, row: Record<string, unknown>): Promise<boolean> {
    const { error } = await db.from(table).insert(row);
    if (error) {
      if (error.code === DUPLICATE) return false;
      fail(table, error);
    }
    return true;
  }

  async function selectOf<T>(table: string, studentId: string, orders: string[]): Promise<T[]> {
    return fetchAll<T>(table, (from, to) => {
      let q = db.from(table).select("*").eq("student_id", studentId);
      for (const o of orders) q = q.order(o, { ascending: true });
      return q.range(from, to) as unknown as PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
    });
  }

  async function studentIdsOf(classId: string): Promise<string[]> {
    if (!UUID.test(classId)) return [];
    const { data, error } = await db
      .from("students").select("id").eq("class_id", classId).order("number", { ascending: true });
    if (error) fail("students", error);
    return ((data ?? []) as { id: string }[]).map((r) => r.id);
  }

  async function selectForClass<T>(table: string, classId: string, orders: string[]): Promise<T[]> {
    const ids = await studentIdsOf(classId);
    if (ids.length === 0) return [];
    return fetchAll<T>(table, (from, to) => {
      let q = db.from(table).select("*").in("student_id", ids);
      for (const o of orders) q = q.order(o, { ascending: true });
      return q.range(from, to) as unknown as PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
    });
  }

  return {
    async upsertTeacher(id, email) {
      const { error } = await db.from("teachers").upsert({ id, email });
      if (error) fail("teachers", error);
    },
    async teacherById(id) {
      if (!UUID.test(id)) return null;
      const r = await maybeOne<{ id: string; email: string }>("teachers", "id", id);
      return r ? { id: r.id, email: r.email } : null;
    },
    async insertClass(c, rows) {
      const { data, error } = await db
        .from("classes")
        .insert({
          teacher_id: c.teacherId, code: c.code, name: c.name, student_count: c.studentCount,
        })
        .select()
        .single();
      if (error) fail("classes", error);
      const row = toClass(data as ClassDb);
      const { error: sErr } = await db.from("students").insert(
        rows.map((s) => ({ class_id: row.id, number: s.number, secret_hash: s.secretHash })),
      );
      if (sErr) {
        const { error: dErr } = await db.from("classes").delete().eq("id", row.id);
        if (dErr) fail("classes", dErr);
        fail("students", sErr);
      }
      return row;
    },
    async classByCode(code) {
      const r = await maybeOne<ClassDb>("classes", "code", code);
      return r ? toClass(r) : null;
    },
    async classById(id) {
      if (!UUID.test(id)) return null;
      const r = await maybeOne<ClassDb>("classes", "id", id);
      return r ? toClass(r) : null;
    },
    async classesOf(teacherId) {
      const { data, error } = await db
        .from("classes").select("*").eq("teacher_id", teacherId).order("created_at", { ascending: true });
      if (error) fail("classes", error);
      return (data as ClassDb[]).map(toClass);
    },
    async codeTaken(code) {
      const { count, error } = await db
        .from("classes").select("id", { count: "exact", head: true }).eq("code", code);
      if (error) fail("classes", error);
      return (count ?? 0) > 0;
    },
    async studentsOf(classId) {
      const { data, error } = await db
        .from("students").select("*").eq("class_id", classId).order("number", { ascending: true });
      if (error) fail("students", error);
      return (data as StudentDb[]).map(toStudent);
    },
    async studentById(id) {
      if (!UUID.test(id)) return null;
      const r = await maybeOne<StudentDb>("students", "id", id);
      return r ? toStudent(r) : null;
    },
    async setSecretHash(studentId, hash) {
      const { data, error } = await db
        .from("students").update({ secret_hash: hash }).eq("id", studentId).select("id");
      if (error) fail("students", error);
      if (!data || data.length === 0) throw new Error("not found");
    },
    async bumpSessionVersion(classId) {
      const { data, error } = await db
        .from("classes").select("session_version").eq("id", classId).maybeSingle();
      if (error) fail("classes", error);
      if (!data) throw new Error("not found");
      const next = (data as { session_version: number }).session_version + 1;
      const { error: uErr } = await db
        .from("classes").update({ session_version: next }).eq("id", classId);
      if (uErr) fail("classes", uErr);
      return next;
    },
    async addFailure(studentId, at) {
      const { error } = await db
        .from("login_failures").insert({ student_id: studentId, at: at.toISOString() });
      if (error) fail("login_failures", error);
    },
    async failuresSince(studentId, since) {
      const { count, error } = await db
        .from("login_failures").select("id", { count: "exact", head: true })
        .eq("student_id", studentId).gte("at", since.toISOString());
      if (error) fail("login_failures", error);
      return count ?? 0;
    },
    async clearFailures(studentId) {
      const { error } = await db.from("login_failures").delete().eq("student_id", studentId);
      if (error) fail("login_failures", error);
    },
    async hit(key, at) {
      const { error } = await db.from("rate_limits").insert({ key, at: at.toISOString() });
      if (error) fail("rate_limits", error);
    },
    async hitsSince(key, since) {
      const { count, error } = await db
        .from("rate_limits").select("id", { count: "exact", head: true })
        .eq("key", key).gte("at", since.toISOString());
      if (error) fail("rate_limits", error);
      return count ?? 0;
    },
    async startReading(sid, slug, at) {
      const row = { student_id: sid, tale_slug: slug, started_at: at.toISOString() };
      if (await insertOnce("progress", row)) return { startedAt: new Date(at) };
      const { data, error } = await db
        .from("progress").select("*").eq("student_id", sid).eq("tale_slug", slug).single();
      if (error) fail("progress", error);
      const cur = data as ProgressDb;
      if (cur.started_at) return { startedAt: new Date(cur.started_at) };
      // Row exists without a start (read before it was reported): set it only if still empty.
      const { error: uErr } = await db
        .from("progress").update({ started_at: at.toISOString() })
        .eq("student_id", sid).eq("tale_slug", slug).is("started_at", null);
      if (uErr) fail("progress", uErr);
      const { data: again, error: gErr } = await db
        .from("progress").select("started_at").eq("student_id", sid).eq("tale_slug", slug).single();
      if (gErr) fail("progress", gErr);
      return { startedAt: new Date((again as { started_at: string }).started_at) };
    },
    async progressOf(sid) {
      const rows = await selectOf<ProgressDb>("progress", sid, ["tale_slug"]);
      return rows.map((r): ProgressRow => ({
        taleSlug: r.tale_slug, startedAt: day(r.started_at), readDone: r.read_done, readAt: day(r.read_at),
      }));
    },
    async markRead(sid, slug, at) {
      const { data, error } = await db
        .from("progress").update({ read_done: true, read_at: at.toISOString() })
        .eq("student_id", sid).eq("tale_slug", slug).eq("read_done", false).select("tale_slug");
      if (error) fail("progress", error);
      if (data && data.length > 0) return true;
      // No row to flip: either already read, or never started.
      return insertOnce("progress", {
        student_id: sid, tale_slug: slug, read_done: true, read_at: at.toISOString(),
      });
    },
    async addFind(sid, kind, itemId, slug) {
      return insertOnce("finds", { student_id: sid, kind, item_id: itemId, tale_slug: slug });
    },
    async findsOf(sid) {
      const rows = await selectOf<FindDb>("finds", sid, ["kind", "item_id"]);
      return rows.map((r): FindRow => ({
        kind: r.kind, itemId: r.item_id, taleSlug: r.tale_slug, at: new Date(r.at),
      }));
    },
    async addQuizAnswer(sid, itemId, slug, firstCorrect) {
      return insertOnce("quiz_answers", {
        student_id: sid, item_id: itemId, tale_slug: slug, first_correct: firstCorrect,
      });
    },
    async quizAnswersOf(sid) {
      const rows = await selectOf<QuizDb>("quiz_answers", sid, ["item_id"]);
      return rows.map((r): QuizAnswerRow => ({
        itemId: r.item_id, taleSlug: r.tale_slug, firstCorrect: r.first_correct, at: new Date(r.at),
      }));
    },
    async addWord(sid, lemmaId) {
      return insertOnce("word_box", { student_id: sid, lemma_id: lemmaId });
    },
    async wordsOf(sid) {
      const rows = await selectOf<WordDb>("word_box", sid, ["lemma_id"]);
      return rows.map((r): WordRow => ({
        lemmaId: r.lemma_id, learned: r.learned, addedAt: new Date(r.added_at),
      }));
    },
    async markLearned(sid, lemmaId) {
      const { data, error } = await db
        .from("word_box").update({ learned: true })
        .eq("student_id", sid).eq("lemma_id", lemmaId).eq("learned", false).select("lemma_id");
      if (error) fail("word_box", error);
      return (data?.length ?? 0) > 0;
    },
    async addPoints(sid, reason, ref, amount) {
      return insertOnce("points_log", { student_id: sid, reason, ref, amount });
    },
    async pointsOf(sid, since) {
      const rows = await fetchAll<{ amount: number }>("points_log", (from, to) => {
        let q = db.from("points_log").select("id, amount").eq("student_id", sid);
        if (since) q = q.gte("at", since.toISOString());
        return q.order("id", { ascending: true }).range(from, to);
      });
      return rows.reduce((n, r) => n + r.amount, 0);
    },
    async classPoints(classId, since) {
      const ids = await studentIdsOf(classId);
      if (ids.length === 0) return [];
      const rows = await fetchAll<{ student_id: string; amount: number }>("points_log", (from, to) => {
        let q = db.from("points_log").select("id, student_id, amount").in("student_id", ids);
        if (since) q = q.gte("at", since.toISOString());
        return q.order("id", { ascending: true }).range(from, to);
      });
      const sums = new Map(ids.map((id) => [id, 0]));
      for (const r of rows) sums.set(r.student_id, (sums.get(r.student_id) ?? 0) + r.amount);
      return ids.map((studentId) => ({ studentId, points: sums.get(studentId)! }));
    },
    async addBadge(sid, badgeId) {
      return insertOnce("badges", { student_id: sid, badge_id: badgeId });
    },
    async badgesOf(sid) {
      const rows = await selectOf<BadgeDb>("badges", sid, ["badge_id"]);
      return rows.map((r): BadgeRow => ({ badgeId: r.badge_id, earnedAt: new Date(r.earned_at) }));
    },
    async classBadges(classId) {
      const rows = await selectForClass<BadgeDb>("badges", classId, ["student_id", "badge_id"]);
      return rows.map((r) => ({ studentId: r.student_id, badgeId: r.badge_id }));
    },
    async saveTest(sid, kind, version, answers, score, total) {
      return insertOnce("tests", {
        student_id: sid, kind, test_version: version, answers, score, total,
      });
    },
    async testsOf(sid) {
      const rows = await selectOf<TestDb>("tests", sid, ["kind", "test_version"]);
      return rows.map(toTest);
    },
    async classTests(classId) {
      const rows = await selectForClass<TestDb>("tests", classId, ["student_id", "kind", "test_version"]);
      return rows.map((r) => ({ studentId: r.student_id, ...toTest(r) }));
    },
    async setPostTestOpen(classId, open) {
      const { data, error } = await db
        .from("classes").update({ post_test_open: open }).eq("id", classId).select("id");
      if (error) fail("classes", error);
      if (!data || data.length === 0) throw new Error("not found");
    },
    async reserveAiCall(studentId, classId, dayStr) {
      const { data, error } = await db
        .from("ai_calls").insert({ student_id: studentId, class_id: classId, day: dayStr }).select("id").single();
      if (error) fail("ai_calls", error);
      return (data as { id: number }).id;
    },
    async finishAiCall(id, ok, inputTokens, outputTokens) {
      if (!ok && inputTokens === 0 && outputTokens === 0) {
        const { error } = await db.from("ai_calls").delete().eq("id", id);
        if (error) fail("ai_calls", error);
        return;
      }
      const { error } = await db
        .from("ai_calls").update({ ok, input_tokens: inputTokens, output_tokens: outputTokens }).eq("id", id);
      if (error) fail("ai_calls", error);
    },
    async aiCallsCount(q) {
      let query = db.from("ai_calls").select("id", { count: "exact", head: true }).eq("day", q.day);
      if (q.studentId) query = query.eq("student_id", q.studentId);
      if (q.classId) query = query.eq("class_id", q.classId);
      if (q.upToId !== undefined) query = query.lte("id", q.upToId);
      const { count, error } = await query;
      if (error) fail("ai_calls", error);
      return count ?? 0;
    },
    async aiMonthTotals(monthStart) {
      const [y, m] = monthStart.split("-").map(Number);
      const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
      // All rows: billed failures (ok=false with tokens) count toward the budget too.
      const rows = await fetchAll<{ ok: boolean; input_tokens: number; output_tokens: number }>("ai_calls", (from, to) =>
        db.from("ai_calls").select("id, ok, input_tokens, output_tokens")
          .gte("day", monthStart).lt("day", next)
          .order("id", { ascending: true }).range(from, to) as unknown as PromiseLike<{
          data: { ok: boolean; input_tokens: number; output_tokens: number }[] | null; error: { message: string } | null;
        }>,
      );
      return rows.reduce(
        (t, r) => ({ calls: t.calls + (r.ok ? 1 : 0), input: t.input + r.input_tokens, output: t.output + r.output_tokens }),
        { calls: 0, input: 0, output: 0 },
      );
    },
    async aiSettings() {
      const { data, error } = await db
        .from("ai_settings").select("site_daily_limit, monthly_budget_usd").eq("id", 1).maybeSingle();
      if (error) fail("ai_settings", error);
      const r = data as { site_daily_limit: number; monthly_budget_usd: number | string } | null;
      return r
        ? { siteDailyLimit: r.site_daily_limit, monthlyBudgetUsd: Number(r.monthly_budget_usd) }
        : { siteDailyLimit: 500, monthlyBudgetUsd: 5 };
    },
    async setAiSettings(s) {
      const { error } = await db.from("ai_settings").upsert({
        id: 1, site_daily_limit: s.siteDailyLimit, monthly_budget_usd: s.monthlyBudgetUsd,
      });
      if (error) fail("ai_settings", error);
    },
    async setClassAiLimits(classId, perStudent, perClass) {
      if (!UUID.test(classId)) throw new Error("not found");
      const { data, error } = await db
        .from("classes").update({ ai_student_limit: perStudent, ai_class_limit: perClass })
        .eq("id", classId).select("id");
      if (error) fail("classes", error);
      if (!data || data.length === 0) throw new Error("not found");
    },
  };
}
