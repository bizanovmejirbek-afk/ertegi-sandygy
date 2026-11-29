import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { ClassRow, StudentRow, Store } from "./store";

type ClassDb = {
  id: string; teacher_id: string; code: string; name: string;
  student_count: number; session_version: number;
};
type StudentDb = { id: string; class_id: string; number: number; secret_hash: string };

const toClass = (r: ClassDb): ClassRow => ({
  id: r.id, teacherId: r.teacher_id, code: r.code, name: r.name,
  studentCount: r.student_count, sessionVersion: r.session_version,
});
const toStudent = (r: StudentDb): StudentRow => ({
  id: r.id, classId: r.class_id, number: r.number, secretHash: r.secret_hash,
});

// Ids in the URL come from users; a non-uuid would make Postgres fail (22P02), so it simply matches nothing.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(table: string, error: { message: string }): never {
  throw new Error(`${table}: ${error.message}`);
}

export function createSupabaseStore(url: string, secretKey: string): Store {
  const db = createClient(url, secretKey, { auth: { persistSession: false } });

  async function maybeOne<T>(table: string, column: string, value: string): Promise<T | null> {
    const { data, error } = await db.from(table).select("*").eq(column, value).maybeSingle();
    if (error) fail(table, error);
    return (data as T | null) ?? null;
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
  };
}
